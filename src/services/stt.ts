import LiveAudioStream from '@fugood/react-native-audio-pcm-stream';
import { initWhisper, type WhisperContext } from 'whisper.rn';
import * as FS from 'expo-file-system/legacy';
import { requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { plain } from './downloads';

let whisper: WhisperContext | null = null;
let recording = false;
let chunks: Uint8Array[] = [];
let totalBytes = 0;
let speechSeen = false;
let lastVoice = 0;
let handlersSet = false;
let levelCb: ((l: number) => void) | null = null;
let autoStopCb: (() => void) | null = null;
let autoStopEnabled = true;

const SAMPLE_RATE = 16000;
const MAX_BYTES = SAMPLE_RATE * 2 * 30; // en fazla 30 sn

export const isSttLoaded = () => whisper !== null;
export const isRecording = () => recording;

export async function loadStt(path: string): Promise<void> {
  await releaseStt();
  whisper = await initWhisper({ filePath: plain(path), useGpu: true });
}

export async function releaseStt(): Promise<void> {
  if (recording) await cancelListening();
  try {
    await whisper?.release();
  } catch {
    // yoksay
  }
  whisper = null;
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = globalThis.atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    bin += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return globalThis.btoa(bin);
}

function rms(bytes: Uint8Array): number {
  const n = Math.floor(bytes.length / 2);
  if (!n) return 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, n * 2);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const s = view.getInt16(i * 2, true) / 32768;
    sum += s * s;
  }
  return Math.sqrt(sum / n);
}

function onData(b64: string) {
  if (!recording) return;
  const bytes = b64ToBytes(b64);
  chunks.push(bytes);
  totalBytes += bytes.length;
  const level = Math.min(1, rms(bytes) * 6);
  levelCb?.(level);
  const t = Date.now();
  if (level > 0.14) {
    speechSeen = true;
    lastVoice = t;
  }
  const silent = speechSeen && t - lastVoice > 1400;
  if (autoStopEnabled && (silent || totalBytes >= MAX_BYTES)) {
    const cb = autoStopCb;
    autoStopCb = null;
    cb?.();
  } else if (totalBytes >= MAX_BYTES) {
    const cb = autoStopCb;
    autoStopCb = null;
    cb?.();
  }
}

export async function requestMic(): Promise<boolean> {
  const r = await requestRecordingPermissionsAsync();
  return r.granted;
}

export async function startListening(opts: {
  onLevel: (l: number) => void;
  onAutoStop: () => void;
  autoStopOnSilence: boolean;
}): Promise<void> {
  if (!whisper) throw new Error('Ses tanıma modeli yüklü değil.');
  if (recording) return;
  if (!(await requestMic())) throw new Error('Mikrofon izni verilmedi. Ayarlar > JARVIS Mobile bölümünden izin verebilirsiniz.');
  await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
  chunks = [];
  totalBytes = 0;
  speechSeen = false;
  lastVoice = Date.now();
  levelCb = opts.onLevel;
  autoStopCb = opts.onAutoStop;
  autoStopEnabled = opts.autoStopOnSilence;
  LiveAudioStream.init({ sampleRate: SAMPLE_RATE, channels: 1, bitsPerSample: 16, audioSource: 6, bufferSize: 4096, wavFile: '' });
  if (!handlersSet) {
    LiveAudioStream.on('data', onData);
    handlersSet = true;
  }
  recording = true;
  LiveAudioStream.start();
}

function wavFromPcm(pcm: Uint8Array): Uint8Array {
  const header = new ArrayBuffer(44);
  const v = new DataView(header);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + pcm.length, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, SAMPLE_RATE, true);
  v.setUint32(28, SAMPLE_RATE * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length);
  out.set(new Uint8Array(header), 0);
  out.set(pcm, 44);
  return out;
}

async function halt() {
  recording = false;
  levelCb?.(0);
  levelCb = null;
  autoStopCb = null;
  try {
    LiveAudioStream.stop();
  } catch {
    // yoksay
  }
  await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
}

export async function cancelListening(): Promise<void> {
  await halt();
  chunks = [];
  totalBytes = 0;
}

/** Kaydı bitirir ve Türkçe olarak metne çevirir. Boş/anlamsız sonuçta '' döner. */
export async function stopAndTranscribe(): Promise<string> {
  if (!whisper) throw new Error('Ses tanıma modeli yüklü değil.');
  await halt();
  if (totalBytes < SAMPLE_RATE * 2 * 0.4) {
    chunks = [];
    return ''; // 0,4 saniyeden kısa
  }
  const pcm = new Uint8Array(totalBytes);
  let off = 0;
  for (const c of chunks) {
    pcm.set(c, off);
    off += c.length;
  }
  chunks = [];
  totalBytes = 0;
  const uri = `${FS.cacheDirectory}jarvis-rec.wav`;
  await FS.writeAsStringAsync(uri, bytesToB64(wavFromPcm(pcm)), { encoding: FS.EncodingType.Base64 });
  const { promise } = whisper.transcribe(plain(uri), { language: 'tr', maxThreads: 4, beamSize: 1 });
  const res = await promise;
  await FS.deleteAsync(uri, { idempotent: true });
  const text = res.result.trim();
  if (!text || /^[\[(].*[\])]$/.test(text)) return ''; // [müzik], (sessizlik) gibi çıktılar
  return text;
}
