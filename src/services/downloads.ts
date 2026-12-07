import * as FS from 'expo-file-system/legacy';
import { extractArchive } from 'react-native-sherpa-onnx/extraction';
import { byId } from '../config/models';
import { kvDel, kvGet, kvSet, listInstalled, markInstalled, unmarkInstalled } from '../db/db';
import type { CatalogEntry } from '../types';
import { fmtBytes } from './format';

const ROOT = `${FS.documentDirectory}models/`;

export type DlStatus = 'idle' | 'checking' | 'downloading' | 'paused' | 'extracting' | 'verifying' | 'done' | 'error';
export interface DlState { status: DlStatus; progress: number; message?: string }

const active = new Map<string, FS.DownloadResumable>();
const cancelled = new Set<string>();

export const plain = (uri: string) => uri.replace(/^file:\/\//, '');
const dirFor = (e: CatalogEntry) => `${ROOT}${e.kind}/`;
const filePath = (e: CatalogEntry) => `${dirFor(e)}${e.fileName}`;
const ttsDir = (e: CatalogEntry) => `${dirFor(e)}${e.extractedDir}`;

/** Yüklemeye hazır yerel yol (TTS için klasör, diğerleri için dosya). */
export function localPath(e: CatalogEntry): string {
  return e.kind === 'tts' ? ttsDir(e) : filePath(e);
}

export async function installedMap(): Promise<Map<string, number>> {
  const rows = await listInstalled();
  const m = new Map<string, number>();
  for (const r of rows) {
    const e = byId(r.id);
    if (!e) continue;
    const info = await FS.getInfoAsync(localPath(e));
    if (info.exists) m.set(r.id, r.size);
    else await unmarkInstalled(r.id); // dosya elle silinmiş
  }
  return m;
}

async function remoteSize(url: string): Promise<number | null> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const len = Number(res.headers.get('content-length'));
    return len > 0 ? len : null;
  } catch (e) {
    throw new Error(`Bağlantı doğrulanamadı (${(e as Error).message}). İnternet bağlantınızı kontrol edin veya başka bir model deneyin.`);
  }
}

const MAGIC_OK: Record<string, string[]> = {
  llm: ['GGUF'],
  stt: ['lmgg', 'GGUF', 'ggml'],
};

async function readMagic(path: string): Promise<string> {
  const b64 = await FS.readAsStringAsync(path, { encoding: FS.EncodingType.Base64, position: 0, length: 4 });
  // 4 bayt -> ASCII
  const bin = globalThis.atob(b64);
  return bin;
}

export async function downloadEntry(entry: CatalogEntry, onState: (s: DlState) => void): Promise<void> {
  cancelled.delete(entry.id);
  try {
    onState({ status: 'checking', progress: 0, message: 'Bağlantı doğrulanıyor…' });
    const total = (await remoteSize(entry.url)) ?? entry.approxBytes;

    const free = await FS.getFreeDiskStorageAsync();
    if (free < total * 1.15) {
      throw new Error(`Yeterli boş alan yok. Gereken: yaklaşık ${fmtBytes(total * 1.15)}, boş: ${fmtBytes(free)}.`);
    }
    await FS.makeDirectoryAsync(dirFor(entry), { intermediates: true });

    const part = `${filePath(entry)}.part`;
    const resumeRaw = await kvGet(`dl:${entry.id}`);
    let lastSave = 0;
    const cb = (p: FS.DownloadProgressData) => {
      // Uygulama kapanırsa kaldığı yerden devam edebilmek için ilerleme düzenli saklanır.
      if (Date.now() - lastSave > 4000) {
        lastSave = Date.now();
        const rd = active.get(entry.id)?.savable().resumeData;
        if (rd) void kvSet(`dl:${entry.id}`, rd);
      }
      const done = p.totalBytesWritten;
      const exp = p.totalBytesExpectedToWrite > 0 ? p.totalBytesExpectedToWrite : total;
      onState({ status: 'downloading', progress: Math.min(1, done / exp), message: `${fmtBytes(done)} / ${fmtBytes(exp)}` });
    };
    const task = FS.createDownloadResumable(entry.url, part, {}, cb, resumeRaw ?? undefined);
    active.set(entry.id, task);

    onState({ status: 'downloading', progress: 0, message: resumeRaw ? 'Kaldığı yerden devam ediliyor…' : 'İndirme başlıyor…' });
    const result = resumeRaw ? await task.resumeAsync() : await task.downloadAsync();
    active.delete(entry.id);

    if (cancelled.has(entry.id) || !result) {
      onState({ status: 'paused', progress: 0, message: 'Duraklatıldı' });
      return;
    }
    if (result.status && result.status >= 400) throw new Error(`Sunucu hatası: HTTP ${result.status}`);

    onState({ status: 'verifying', progress: 1, message: 'Dosya bütünlüğü doğrulanıyor…' });
    const info = await FS.getInfoAsync(part);
    if (!info.exists) throw new Error('İndirilen dosya bulunamadı.');
    const size = (info as { size?: number }).size ?? 0;
    const expected = (await remoteSize(entry.url).catch(() => null)) ?? total;
    if (expected && Math.abs(size - expected) > 1024) {
      await FS.deleteAsync(part, { idempotent: true });
      await kvDel(`dl:${entry.id}`);
      throw new Error(`Dosya boyutu beklenenle uyuşmuyor (${fmtBytes(size)} / ${fmtBytes(expected)}). Lütfen yeniden indirin.`);
    }
    if (entry.kind !== 'tts') {
      const magic = await readMagic(part);
      if (!MAGIC_OK[entry.kind]!.includes(magic)) {
        await FS.deleteAsync(part, { idempotent: true });
        await kvDel(`dl:${entry.id}`);
        throw new Error('İndirilen dosya geçerli bir model dosyası değil.');
      }
    }

    await FS.deleteAsync(filePath(entry), { idempotent: true });
    await FS.moveAsync({ from: part, to: filePath(entry) });
    await kvDel(`dl:${entry.id}`);

    if (entry.kind === 'tts') {
      onState({ status: 'extracting', progress: 0, message: 'Ses paketi açılıyor…' });
      await FS.deleteAsync(ttsDir(entry), { idempotent: true });
      await extractArchive({ archivePath: plain(filePath(entry)) } as never, plain(dirFor(entry)), {
        force: true,
        onProgress: (e: { percent: number }) => onState({ status: 'extracting', progress: e.percent / 100, message: 'Ses paketi açılıyor…' }),
      });
      const listing = await FS.readDirectoryAsync(ttsDir(entry)).catch(() => [] as string[]);
      if (!listing.some((f) => f.endsWith('.onnx')) || !listing.includes('tokens.txt')) {
        throw new Error('Ses paketi eksik açıldı (model veya tokens.txt bulunamadı).');
      }
      await FS.deleteAsync(filePath(entry), { idempotent: true }); // arşivi sil, yer aç
    }

    await markInstalled(entry.id, localPath(entry), size);
    onState({ status: 'done', progress: 1, message: 'Hazır' });
  } catch (e) {
    active.delete(entry.id);
    onState({ status: 'error', progress: 0, message: (e as Error).message });
  }
}

/** İndirmeyi duraklatır; ilerleme bilgisi saklanır ve sonra devam edilebilir. */
export async function pauseDownload(id: string): Promise<void> {
  const t = active.get(id);
  if (!t) return;
  cancelled.add(id);
  try {
    const saved = await t.pauseAsync();
    await kvSet(`dl:${id}`, saved.resumeData ?? '');
  } catch {
    // zaten durmuş olabilir
  }
  active.delete(id);
}

export async function deleteEntry(entry: CatalogEntry): Promise<void> {
  await FS.deleteAsync(localPath(entry), { idempotent: true });
  await FS.deleteAsync(`${filePath(entry)}.part`, { idempotent: true });
  await kvDel(`dl:${entry.id}`);
  await unmarkInstalled(entry.id);
}
