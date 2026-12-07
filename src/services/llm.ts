import { initLlama, type LlamaContext } from 'llama.rn';
import { kvDel, kvGet, kvSet, logLoad } from '../db/db';
import type { CatalogEntry } from '../types';
import { plain } from './downloads';

let ctx: LlamaContext | null = null;
let loadedId: string | null = null;
let usingGpu = false;

export const isLlmLoaded = () => ctx !== null;
export const loadedLlmId = () => loadedId;
export const llmUsesGpu = () => usingGpu;

/**
 * Çökme koruması: yükleme başlamadan önce işaret konur, başarılı olunca silinir.
 * Uygulama yükleme sırasında doğrudan çöktüyse (yakalanamayan native hata) işaret kalır;
 * sonraki açılışta GPU kapatılır ve model "başarısız" olarak kaydedilir.
 */
export async function consumeCrashMarker(): Promise<string | null> {
  const id = await kvGet('llm_loading');
  if (!id) return null;
  await logLoad(id, false, 'Yükleme sırasında uygulama kapandı');
  await kvSet('gpu_disabled', '1');
  await kvDel('llm_loading');
  return id;
}

export interface LoadOptions {
  contextSize: number;
  useGpu: boolean;
  hasGpuBackend: boolean;
}

export async function loadLlm(
  entry: CatalogEntry,
  path: string,
  opts: LoadOptions,
  onProgress?: (p: number) => void,
): Promise<{ gpu: boolean }> {
  await unloadLlm();
  const gpuBlocked = (await kvGet('gpu_disabled')) === '1';
  const tryGpu = opts.useGpu && opts.hasGpuBackend && !gpuBlocked;
  const base = {
    model: plain(path),
    n_ctx: opts.contextSize,
    n_batch: 256,
    n_threads: 4,
    use_mmap: true,
    use_mlock: false,
  };
  await kvSet('llm_loading', entry.id);
  try {
    let gpu = false;
    try {
      ctx = await initLlama({ ...base, n_gpu_layers: tryGpu ? 99 : 0 }, (p) => onProgress?.(p / 100));
      gpu = tryGpu;
    } catch (e) {
      if (!tryGpu) throw e;
      // GPU başlatılamadı: CPU ile tekrar dene.
      ctx = await initLlama({ ...base, n_gpu_layers: 0 }, (p) => onProgress?.(p / 100));
    }
    loadedId = entry.id;
    usingGpu = gpu;
    await logLoad(entry.id, true, gpu ? 'GPU' : 'CPU');
    return { gpu };
  } catch (e) {
    ctx = null;
    loadedId = null;
    await logLoad(entry.id, false, (e as Error).message);
    throw e;
  } finally {
    await kvDel('llm_loading');
  }
}

export async function unloadLlm(): Promise<void> {
  if (ctx) {
    try {
      await ctx.release();
    } catch {
      // yoksay
    }
  }
  ctx = null;
  loadedId = null;
  usingGpu = false;
}

export interface ToolSpec {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: { id?: string; type: 'function'; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
}

export interface GenResult {
  text: string;
  toolCalls: { id?: string; name: string; args: string }[];
  tokensPerSecond: number;
}

export async function generate(
  messages: LlmMessage[],
  opts: { tools?: ToolSpec[]; maxTokens?: number; onToken?: (piece: string) => void },
): Promise<GenResult> {
  if (!ctx) throw new Error('Yapay zekâ modeli yüklü değil.');
  const hasTools = !!opts.tools?.length;
  const res = await ctx.completion(
    {
      messages: messages as never,
      n_predict: opts.maxTokens ?? 512,
      temperature: 0.7,
      top_p: 0.8,
      top_k: 20,
      penalty_repeat: 1.1,
      jinja: true,
      enable_thinking: false, // Uzun "düşünme" çıktısı arayüzü doldurmasın
      reasoning_format: 'auto',
      ...(hasTools ? { tools: opts.tools as never, tool_choice: 'auto' } : {}),
    },
    (d) => {
      const piece = (d as { content?: string; token?: string }).content ?? (d as { token?: string }).token ?? '';
      if (piece) opts.onToken?.(piece);
    },
  );
  const timings = (res as { timings?: { predicted_per_second?: number } }).timings;
  return {
    text: (res.content ?? res.text ?? '').trim(),
    toolCalls: (res.tool_calls ?? []).map((t) => ({ id: t.id, name: t.function.name, args: t.function.arguments })),
    tokensPerSecond: timings?.predicted_per_second ?? 0,
  };
}

export async function stopGeneration(): Promise<void> {
  try {
    await ctx?.stopCompletion();
  } catch {
    // yoksay
  }
}
