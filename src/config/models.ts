import type { CatalogEntry } from '../types';

const MB = 1024 * 1024;
const GB = 1024 * MB;

/**
 * MODEL KATALOĞU
 *
 * verified: true  -> bağlantı geliştirme sırasında GitHub üzerinden doğrulandı (dosya adı ve boyut).
 * verified: false -> bağlantı doğrulanamadı (geliştirme ortamından Hugging Face'e erişim yoktu).
 *                    Uygulama indirmeden önce bağlantıyı sunucuya sorarak kontrol eder;
 *                    çalışmazsa anlaşılır bir hata gösterir.
 */
export const CATALOG: CatalogEntry[] = [
  // ---------- Sohbet modelleri (Qwen 3.5, GGUF, Q4_K_M) ----------
  {
    id: 'qwen3.5-0.8b-q4km',
    kind: 'llm',
    name: 'Qwen 3.5 · 0.8B',
    paramsLabel: '0,8 milyar parametre · Q4_K_M',
    url: 'https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/main/Qwen3.5-0.8B-Q4_K_M.gguf',
    fileName: 'Qwen3.5-0.8B-Q4_K_M.gguf',
    approxBytes: 0.55 * GB,
    kvBytesPerToken: 12 * 1024,
    overheadBytes: 250 * MB,
    license: 'Apache-2.0 (Qwen)',
    source: 'huggingface.co/unsloth/Qwen3.5-0.8B-GGUF',
    verified: false,
  },
  {
    id: 'qwen3.5-2b-q4km',
    kind: 'llm',
    name: 'Qwen 3.5 · 2B',
    paramsLabel: '2 milyar parametre · Q4_K_M',
    url: 'https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/main/Qwen3.5-2B-Q4_K_M.gguf',
    fileName: 'Qwen3.5-2B-Q4_K_M.gguf',
    approxBytes: 1.35 * GB,
    kvBytesPerToken: 28 * 1024,
    overheadBytes: 300 * MB,
    license: 'Apache-2.0 (Qwen)',
    source: 'huggingface.co/unsloth/Qwen3.5-2B-GGUF',
    verified: false,
  },
  {
    id: 'qwen3.5-4b-q4km',
    kind: 'llm',
    name: 'Qwen 3.5 · 4B',
    paramsLabel: '4 milyar parametre · Q4_K_M',
    url: 'https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/resolve/main/Qwen3.5-4B-Q4_K_M.gguf',
    fileName: 'Qwen3.5-4B-Q4_K_M.gguf',
    approxBytes: 2.7 * GB,
    kvBytesPerToken: 48 * 1024,
    overheadBytes: 400 * MB,
    license: 'Apache-2.0 (Qwen)',
    source: 'huggingface.co/unsloth/Qwen3.5-4B-GGUF',
    verified: false,
  },

  // ---------- Ses tanıma (çok dilli Whisper, Türkçe destekli) ----------
  {
    id: 'whisper-tiny-q5_1',
    kind: 'stt',
    name: 'Whisper Tiny (çok dilli)',
    paramsLabel: '39 milyon parametre · q5_1',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny-q5_1.bin',
    fileName: 'ggml-tiny-q5_1.bin',
    approxBytes: 31 * MB,
    overheadBytes: 120 * MB,
    license: 'MIT (OpenAI Whisper)',
    source: 'huggingface.co/ggerganov/whisper.cpp',
    verified: false,
    note: 'Çok hızlı ama Türkçede hata payı yüksek.',
  },
  {
    id: 'whisper-base-q5_1',
    kind: 'stt',
    name: 'Whisper Base (çok dilli)',
    paramsLabel: '74 milyon parametre · q5_1',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin',
    fileName: 'ggml-base-q5_1.bin',
    approxBytes: 57 * MB,
    overheadBytes: 160 * MB,
    license: 'MIT (OpenAI Whisper)',
    source: 'huggingface.co/ggerganov/whisper.cpp',
    verified: false,
    note: 'Düşük donanım için dengeli seçenek.',
  },
  {
    id: 'whisper-small-q5_1',
    kind: 'stt',
    name: 'Whisper Small (çok dilli)',
    paramsLabel: '244 milyon parametre · q5_1',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin',
    fileName: 'ggml-small-q5_1.bin',
    approxBytes: 181 * MB,
    overheadBytes: 350 * MB,
    license: 'MIT (OpenAI Whisper)',
    source: 'huggingface.co/ggerganov/whisper.cpp',
    verified: false,
    note: 'Türkçe için en iyi doğruluk; orta ve üst donanım önerilir.',
  },

  // ---------- Seslendirme (Piper Türkçe, Sherpa-ONNX paketi) ----------
  {
    id: 'piper-tr-dfki-int8',
    kind: 'tts',
    name: 'Piper Türkçe · dfki',
    paramsLabel: 'VITS · int8 (küçük)',
    url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-tr_TR-dfki-medium-int8.tar.bz2',
    fileName: 'vits-piper-tr_TR-dfki-medium-int8.tar.bz2',
    approxBytes: 21135582,
    overheadBytes: 150 * MB,
    license: 'Piper ses lisansı — kullanmadan önce kaynak sayfasından kontrol edin',
    source: 'github.com/k2-fsa/sherpa-onnx (tts-models)',
    verified: true,
    extractedDir: 'vits-piper-tr_TR-dfki-medium-int8',
  },
  {
    id: 'piper-tr-fahrettin-int8',
    kind: 'tts',
    name: 'Piper Türkçe · fahrettin',
    paramsLabel: 'VITS · int8 (küçük)',
    url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-tr_TR-fahrettin-medium-int8.tar.bz2',
    fileName: 'vits-piper-tr_TR-fahrettin-medium-int8.tar.bz2',
    approxBytes: 21118817,
    overheadBytes: 150 * MB,
    license: 'Piper ses lisansı — kullanmadan önce kaynak sayfasından kontrol edin',
    source: 'github.com/k2-fsa/sherpa-onnx (tts-models)',
    verified: true,
    extractedDir: 'vits-piper-tr_TR-fahrettin-medium-int8',
  },
  {
    id: 'piper-tr-fettah-int8',
    kind: 'tts',
    name: 'Piper Türkçe · fettah',
    paramsLabel: 'VITS · int8 (küçük)',
    url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-tr_TR-fettah-medium-int8.tar.bz2',
    fileName: 'vits-piper-tr_TR-fettah-medium-int8.tar.bz2',
    approxBytes: 21186168,
    overheadBytes: 150 * MB,
    license: 'Piper ses lisansı — kullanmadan önce kaynak sayfasından kontrol edin',
    source: 'github.com/k2-fsa/sherpa-onnx (tts-models)',
    verified: true,
    extractedDir: 'vits-piper-tr_TR-fettah-medium-int8',
  },
];

export const byId = (id: string) => CATALOG.find((e) => e.id === id);
export const byKind = (k: CatalogEntry['kind']) => CATALOG.filter((e) => e.kind === k);
