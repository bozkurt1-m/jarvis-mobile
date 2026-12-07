import { createStreamingTTS } from 'react-native-sherpa-onnx/tts';
import type { StreamingTtsEngine, TtsStreamController } from 'react-native-sherpa-onnx/tts';
import { cleanForSpeech, splitSentences } from './format';
import { plain } from './downloads';

let engine: StreamingTtsEngine | null = null;
let sampleRate = 22050;
let speaking = false;
let stopFlag = false;
let controller: TtsStreamController | null = null;

export const isTtsLoaded = () => engine !== null;
export const isSpeaking = () => speaking;

export async function loadTts(dir: string): Promise<void> {
  await releaseTts();
  engine = await createStreamingTTS({
    modelPath: { type: 'file', path: plain(dir) },
    modelType: 'vits',
    numThreads: 2,
    provider: 'cpu',
  });
  sampleRate = await engine.getSampleRate();
}

export async function releaseTts(): Promise<void> {
  await stopSpeaking();
  try {
    await engine?.destroy();
  } catch {
    // yoksay
  }
  engine = null;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Metni cümle cümle seslendirir. Bitince veya durdurulunca çözülür. */
export async function speak(
  rawText: string,
  opts: { speed: number; onLevel?: (l: number) => void },
): Promise<void> {
  if (!engine) return;
  const text = cleanForSpeech(rawText);
  if (!text) return;
  await stopSpeaking();
  stopFlag = false;
  speaking = true;
  const eng = engine;
  let playUntil = Date.now();
  try {
    await eng.startPcmPlayer(sampleRate, 1);
    for (const sentence of splitSentences(text)) {
      if (stopFlag) break;
      await new Promise<void>((resolve) => {
        eng
          .generateSpeechStream(sentence, { sid: 0, speed: opts.speed }, {
            onChunk: (c) => {
              if (stopFlag) return;
              void eng.writePcmChunk(c.samples);
              playUntil = Math.max(playUntil, Date.now()) + (c.samples.length / c.sampleRate) * 1000;
              if (opts.onLevel && c.samples.length) {
                let sum = 0;
                const n = Math.min(c.samples.length, 2048);
                for (let i = 0; i < n; i++) sum += c.samples[i]! * c.samples[i]!;
                opts.onLevel(Math.min(1, Math.sqrt(sum / n) * 5));
              }
            },
            onEnd: () => resolve(),
            onError: () => resolve(),
          })
          .then((c) => {
            controller = c;
          })
          .catch(() => resolve());
      });
    }
    if (!stopFlag) await sleep(Math.max(0, playUntil - Date.now()) + 200); // çalma bitsin
  } finally {
    controller = null;
    try {
      await eng.stopPcmPlayer();
    } catch {
      // yoksay
    }
    opts.onLevel?.(0);
    speaking = false;
  }
}

export async function stopSpeaking(): Promise<void> {
  if (!speaking) return;
  stopFlag = true;
  try {
    await controller?.cancel();
    await engine?.cancelSpeechStream();
    await engine?.stopPcmPlayer();
  } catch {
    // yoksay
  }
}
