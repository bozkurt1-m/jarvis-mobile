export type Role = 'system' | 'user' | 'assistant' | 'tool';

export interface ChatMessage {
  id?: number;
  role: Role;
  content: string;
  createdAt?: number;
}

export type JarvisStatus =
  | 'booting'
  | 'idle'
  | 'loading_model'
  | 'listening'
  | 'transcribing'
  | 'thinking'
  | 'speaking'
  | 'error';

export type ModelKind = 'llm' | 'stt' | 'tts';

export interface CatalogEntry {
  id: string;
  kind: ModelKind;
  name: string;
  paramsLabel: string;
  /** Doğrudan indirme bağlantısı. */
  url: string;
  /** Cihazda saklanacak dosya adı (TTS için arşiv dosyası adı). */
  fileName: string;
  /** Yaklaşık indirme boyutu (bayt). Gerçek boyut indirmeden önce sunucudan alınır. */
  approxBytes: number;
  /** Modelin ağırlıkları dışında, bağlam başına tahmini bellek (bayt/token). */
  kvBytesPerToken?: number;
  /** Çalışma sırasında ağırlıklar dışında gereken sabit bellek (bayt). */
  overheadBytes: number;
  license: string;
  source: string;
  /** Bağlantı yazarken GitHub/HF üzerinden doğrulandı mı? */
  verified: boolean;
  /** TTS arşivi: açıldıktan sonra oluşan klasör adı. */
  extractedDir?: string;
  note?: string;
}

export interface HardwareInfo {
  deviceName: string;
  os: string;
  osVersion: string;
  cpuArch: string[];
  totalRamBytes: number;
  /** Tahmini kullanılabilir RAM (işletim sistemi payı düşülmüş). */
  usableRamBytes: number;
  totalDiskBytes: number;
  freeDiskBytes: number;
  accelerators: string[];
  hasGpuBackend: boolean;
  isEmulator: boolean;
}

export type Fit = 'recommended' | 'ok' | 'tight' | 'no';

export interface ModelAssessment {
  entry: CatalogEntry;
  fit: Fit;
  estimatedRamBytes: number;
  reason: string;
}

export interface Settings {
  autoSpeak: boolean;
  speechRate: number;
  useGpu: boolean;
  contextSize: number;
  unloadInBackground: boolean;
  autoStopOnSilence: boolean;
  preferredLlmId: string | null;
  preferredSttId: string | null;
  preferredTtsId: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  autoSpeak: true,
  speechRate: 1.0,
  useGpu: true,
  contextSize: 2048,
  unloadInBackground: true,
  autoStopOnSilence: true,
  preferredLlmId: null,
  preferredSttId: null,
  preferredTtsId: null,
};
