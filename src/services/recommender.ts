import { CATALOG } from '../config/models';
import type { CatalogEntry, Fit, HardwareInfo, ModelAssessment } from '../types';
import { fmtBytes } from './format';

const MB = 1024 * 1024;
/** Uygulamanın kendisi, arayüz ve diğer modeller (STT + TTS) için ayrılan bellek. */
const APP_RESERVE = 450 * MB;

export function estimateRam(entry: CatalogEntry, contextSize: number, actualBytes?: number): number {
  const weights = actualBytes ?? entry.approxBytes;
  const kv = (entry.kvBytesPerToken ?? 0) * contextSize;
  // Ağırlıklar dosyadan bellek eşlemesiyle (mmap) okunur; yine de en kötü durum için tamamı sayılır.
  return weights + kv + entry.overheadBytes;
}

export function assess(
  entry: CatalogEntry,
  hw: HardwareInfo,
  opts: { contextSize: number; installedBytes?: number; failedIds: Set<string> },
): ModelAssessment {
  const est = estimateRam(entry, opts.contextSize, opts.installedBytes);
  const avail = Math.max(0, hw.usableRamBytes - (entry.kind === 'llm' ? APP_RESERVE : 0));
  const needsDownload = opts.installedBytes == null;

  let fit: Fit;
  let reason: string;

  if (opts.failedIds.has(entry.id)) {
    fit = 'no';
    reason = 'Bu cihazda daha önce yüklenemedi. Daha küçük bir model deneyin.';
  } else if (needsDownload && hw.freeDiskBytes > 0 && hw.freeDiskBytes < entry.approxBytes * 1.2) {
    fit = 'no';
    reason = `Depolama yetersiz: ${fmtBytes(entry.approxBytes)} indirme için yaklaşık ${fmtBytes(entry.approxBytes * 1.2)} boş alan gerekir.`;
  } else if (hw.usableRamBytes === 0) {
    fit = 'ok';
    reason = 'Bellek bilgisi okunamadı; yükleme sonucuna göre karar verilecek.';
  } else if (est <= avail * 0.6) {
    fit = 'recommended';
    reason = 'Bu cihaz için rahat çalışır.';
  } else if (est <= avail * 0.8) {
    fit = 'ok';
    reason = 'Çalışır; uzun sohbetlerde yavaşlayabilir.';
  } else if (est <= avail * 0.95) {
    fit = 'tight';
    reason = 'Bellek sınırda. Uygulama kapanabilir; daha küçük model önerilir.';
  } else {
    fit = 'no';
    reason = `Tahmini ${fmtBytes(est)} bellek gerekir; bu cihazın kullanılabilir belleği yaklaşık ${fmtBytes(avail)}.`;
  }
  return { entry, fit, estimatedRamBytes: est, reason };
}

export function assessAll(
  kind: CatalogEntry['kind'],
  hw: HardwareInfo,
  opts: { contextSize: number; installed: Map<string, number>; failedIds: Set<string> },
): ModelAssessment[] {
  return CATALOG.filter((e) => e.kind === kind).map((e) =>
    assess(e, hw, { contextSize: opts.contextSize, installedBytes: opts.installed.get(e.id), failedIds: opts.failedIds }),
  );
}

/** En büyük uygun modeli seçer; hiçbiri uygun değilse en küçüğünü önerir. */
export function recommendLlm(list: ModelAssessment[]): ModelAssessment {
  const bySize = [...list].sort((a, b) => b.entry.approxBytes - a.entry.approxBytes);
  return (
    bySize.find((a) => a.fit === 'recommended') ??
    bySize.find((a) => a.fit === 'ok') ??
    bySize.find((a) => a.fit === 'tight') ??
    bySize[bySize.length - 1]!
  );
}

export function recommendStt(hw: HardwareInfo): string {
  const gb = hw.usableRamBytes / 1024 ** 3;
  if (gb >= 3) return 'whisper-small-q5_1';
  if (gb >= 1.5) return 'whisper-base-q5_1';
  return 'whisper-tiny-q5_1';
}

export const recommendTts = (): string => 'piper-tr-dfki-int8';

/** Yükleme başarısız olursa bir alt boyuta geçmek için. */
export function nextSmallerLlm(currentId: string): CatalogEntry | null {
  const llms = CATALOG.filter((e) => e.kind === 'llm').sort((a, b) => a.approxBytes - b.approxBytes);
  const i = llms.findIndex((e) => e.id === currentId);
  return i > 0 ? llms[i - 1]! : null;
}
