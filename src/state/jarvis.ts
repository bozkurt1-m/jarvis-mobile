import { useSyncExternalStore } from 'react';
import { Alert, AppState } from 'react-native';
import { makeMutable } from 'react-native-reanimated';
import * as Battery from 'expo-battery';
import { byId, CATALOG } from '../config/models';
import * as DB from '../db/db';
import {
  DEFAULT_SETTINGS,
  type CatalogEntry, type ChatMessage, type HardwareInfo, type JarvisStatus, type ModelAssessment, type Settings,
} from '../types';
import { deleteEntry, downloadEntry, installedMap, localPath, pauseDownload, type DlState } from '../services/downloads';
import { analyzeHardware } from '../services/hardware';
import { consumeCrashMarker, generate, isLlmLoaded, llmUsesGpu, loadedLlmId, loadLlm, stopGeneration, unloadLlm, type LlmMessage } from '../services/llm';
import { assessAll, nextSmallerLlm, recommendLlm, recommendStt, recommendTts } from '../services/recommender';
import * as STT from '../services/stt';
import * as TTS from '../services/tts';
import { executeToolCall, initNotifications, toolSpecs } from '../services/tools';
import { stripThink } from '../services/format';

/** Animasyonlu çekirdeğin okuduğu ses seviyesi (0..1). React durumundan bağımsızdır, yeniden çizim tetiklemez. */
export const levelValue = makeMutable(0);

export interface JarvisState {
  booted: boolean;
  status: JarvisStatus;
  statusDetail: string;
  hardware: HardwareInfo | null;
  settings: Settings;
  installed: Record<string, number>;
  assessments: { llm: ModelAssessment[]; stt: ModelAssessment[]; tts: ModelAssessment[] };
  recommended: { llm: string | null; stt: string | null; tts: string | null };
  downloads: Record<string, DlState>;
  loaded: { llm: string | null; stt: string | null; tts: string | null; gpu: boolean };
  conversationId: number | null;
  messages: ChatMessage[];
  conversations: DB.Conversation[];
  streaming: string;
  error: string | null;
  tokensPerSecond: number;
}

let state: JarvisState = {
  booted: false,
  status: 'booting',
  statusDetail: '',
  hardware: null,
  settings: { ...DEFAULT_SETTINGS },
  installed: {},
  assessments: { llm: [], stt: [], tts: [] },
  recommended: { llm: null, stt: null, tts: null },
  downloads: {},
  loaded: { llm: null, stt: null, tts: null, gpu: false },
  conversationId: null,
  messages: [],
  conversations: [],
  streaming: '',
  error: null,
  tokensPerSecond: 0,
};
const listeners = new Set<() => void>();
const set = (patch: Partial<JarvisState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
export const getState = () => state;
export function useJarvis(): JarvisState {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => state);
}

const setStatus = (status: JarvisStatus, statusDetail = '') => set({ status, statusDetail });
const idle = () => setStatus('idle');

let busy = false; // aynı anda tek yanıt
let userStopped = false;
let slowCount = 0;

function humanError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/memory|alloc|bellek/i.test(msg)) return 'Bellek yetersiz. Daha küçük bir model seçin veya diğer uygulamaları kapatın.';
  if (/not found|no such file|ENOENT/i.test(msg)) return 'Model dosyası bulunamadı. Model yönetiminden yeniden indirin.';
  if (/network|internet|fetch/i.test(msg)) return 'Ağ bağlantısı kurulamadı. İndirme için internet gerekir; indirilmiş modeller internetsiz çalışır.';
  return msg;
}

// ---------- Açılış ----------
export async function boot(): Promise<void> {
  try {
    const settings = await DB.loadSettings();
    set({ settings });
    await initNotifications().catch(() => undefined);
    const crashed = await consumeCrashMarker();
    const hardware = await analyzeHardware();
    set({ hardware });
    await refreshModels();
    const convs = await DB.listConversations();
    set({ conversations: convs });
    if (convs[0]) await openConversation(convs[0].id);
    set({ booted: true });
    if (crashed) {
      const name = byId(crashed)?.name ?? crashed;
      set({ error: `${name} yüklenirken uygulama kapanmıştı. GPU kapatıldı; daha küçük bir model önerilir.` });
    }
    await autoLoadLlm();
    if (!state.loaded.llm) idle();
  } catch (e) {
    set({ booted: true, status: 'error', error: humanError(e) });
  }
}

export async function refreshModels(): Promise<void> {
  const hw = state.hardware;
  if (!hw) return;
  const installedM = await installedMap();
  const failed = await DB.failedModelIds();
  const opts = { contextSize: state.settings.contextSize, installed: installedM, failedIds: failed };
  const llm = assessAll('llm', hw, opts);
  const stt = assessAll('stt', hw, opts);
  const tts = assessAll('tts', hw, opts);
  set({
    installed: Object.fromEntries(installedM),
    assessments: { llm, stt, tts },
    recommended: { llm: recommendLlm(llm).entry.id, stt: recommendStt(hw), tts: recommendTts() },
  });
}

function pickInstalled(kind: CatalogEntry['kind']): CatalogEntry | null {
  const s = state.settings;
  const preferred = kind === 'llm' ? s.preferredLlmId : kind === 'stt' ? s.preferredSttId : s.preferredTtsId;
  if (preferred && state.installed[preferred] != null) return byId(preferred) ?? null;
  const rec = state.recommended[kind];
  if (rec && state.installed[rec] != null) return byId(rec) ?? null;
  const any = CATALOG.filter((e) => e.kind === kind && state.installed[e.id] != null).sort((a, b) => b.approxBytes - a.approxBytes)[0];
  return any ?? null;
}

async function autoLoadLlm() {
  const e = pickInstalled('llm');
  if (e) await loadModel(e.id);
}

// ---------- Model yükleme ----------
export async function loadModel(id: string): Promise<boolean> {
  const e = byId(id);
  if (!e || state.installed[id] == null) {
    set({ error: 'Bu model henüz indirilmedi.' });
    return false;
  }
  try {
    if (e.kind === 'llm') {
      setStatus('loading_model', `${e.name} yükleniyor…`);
      const hw = state.hardware;
      const { gpu } = await loadLlm(e, localPath(e), {
        contextSize: state.settings.contextSize,
        useGpu: state.settings.useGpu,
        hasGpuBackend: !!hw?.hasGpuBackend,
      }, (p) => set({ statusDetail: `${e.name} yükleniyor… %${Math.round(p * 100)}` }));
      set({ loaded: { ...state.loaded, llm: id, gpu }, error: null });
    } else if (e.kind === 'stt') {
      setStatus('loading_model', 'Ses tanıma modeli yükleniyor…');
      await STT.loadStt(localPath(e));
      set({ loaded: { ...state.loaded, stt: id } });
    } else {
      setStatus('loading_model', 'Ses modeli yükleniyor…');
      await TTS.loadTts(localPath(e));
      set({ loaded: { ...state.loaded, tts: id } });
    }
    idle();
    return true;
  } catch (err) {
    const smaller = e.kind === 'llm' ? nextSmallerLlm(id) : null;
    const hint = smaller ? ` ${smaller.name} modelini deneyebilirsiniz.` : '';
    set({ error: `${e.name} yüklenemedi: ${humanError(err)}${hint}` });
    await refreshModels();
    idle();
    return false;
  }
}

async function ensureStt(): Promise<boolean> {
  if (STT.isSttLoaded()) return true;
  const e = pickInstalled('stt');
  if (!e) { set({ error: 'Ses tanıma modeli indirilmemiş. Model yönetimi ekranından indirin.' }); return false; }
  return loadModel(e.id);
}
async function ensureTts(): Promise<boolean> {
  if (TTS.isTtsLoaded()) return true;
  const e = pickInstalled('tts');
  return e ? loadModel(e.id) : false;
}

export async function unloadAll(): Promise<void> {
  await TTS.releaseTts();
  await STT.releaseStt();
  await unloadLlm();
  set({ loaded: { llm: null, stt: null, tts: null, gpu: false } });
  idle();
}

// ---------- İndirme ----------
export async function startDownload(id: string): Promise<void> {
  const e = byId(id);
  if (!e) return;
  const onState = (s: DlState) => set({ downloads: { ...state.downloads, [id]: s } });
  await downloadEntry(e, onState);
  await refreshModels();
  if (state.downloads[id]?.status === 'done' && e.kind === 'llm' && !isLlmLoaded()) await loadModel(id);
}
export const pauseDl = (id: string) => pauseDownload(id);

export async function downloadRecommended(): Promise<void> {
  const { llm, stt, tts } = state.recommended;
  for (const id of [llm, stt, tts]) {
    if (id && state.installed[id] == null) await startDownload(id);
  }
}

export async function removeModel(id: string): Promise<void> {
  const e = byId(id);
  if (!e) return;
  if (state.loaded[e.kind] === id) {
    if (e.kind === 'llm') await unloadLlm();
    else if (e.kind === 'stt') await STT.releaseStt();
    else await TTS.releaseTts();
    set({ loaded: { ...state.loaded, [e.kind]: null } });
  }
  await deleteEntry(e);
  const dl = { ...state.downloads };
  delete dl[id];
  set({ downloads: dl });
  await refreshModels();
}

export async function selectModel(id: string): Promise<void> {
  const e = byId(id);
  if (!e) return;
  const key = e.kind === 'llm' ? 'preferredLlmId' : e.kind === 'stt' ? 'preferredSttId' : 'preferredTtsId';
  await updateSettings({ [key]: id } as Partial<Settings>);
  await loadModel(id);
}

// ---------- Ayarlar ----------
export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const next = { ...state.settings, ...patch };
  set({ settings: next });
  await DB.saveSettings(next);
  if ('contextSize' in patch) await refreshModels();
}

// ---------- Sohbet ----------
export async function newChat(): Promise<void> {
  await stopAll();
  const id = await DB.createConversation();
  set({ conversationId: id, messages: [], streaming: '', conversations: await DB.listConversations() });
}
export async function openConversation(id: number): Promise<void> {
  set({ conversationId: id, messages: await DB.getMessages(id), streaming: '' });
}
export async function deleteConversation(id: number): Promise<void> {
  await DB.deleteConversation(id);
  const convs = await DB.listConversations();
  set({ conversations: convs });
  if (state.conversationId === id) {
    if (convs[0]) await openConversation(convs[0].id);
    else set({ conversationId: null, messages: [] });
  }
}

function localIso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${sign}${p(Math.floor(Math.abs(off) / 60))}:${p(Math.abs(off) % 60)}`;
}

function systemPrompt(context: string): string {
  const now = new Date();
  const human = now.toLocaleString('tr-TR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  return [
    'Sen JARVIS adında, kullanıcının telefonunda internetsiz çalışan kişisel bir yapay zekâ asistanısın.',
    'Her zaman Türkçe, kısa, net ve nazik yanıt ver. Bilmediğin şeyi uydurma; emin değilsen söyle.',
    'Telefonla ilgili bir işlem istenirse ilgili aracı çağır. Aracı olmayan bir işlemi yapabildiğini söyleme.',
    'Kullanıcı bir şeyin hatırlanmasını isterse save_memory aracını kullan.',
    `Şu an: ${human}. Tarih/saat gereken araçlarda bu ISO değerini temel al: ${localIso(now)}`,
    context ? `Kullanıcı hakkında bildiklerin:\n${context}` : '',
  ].filter(Boolean).join('\n');
}

/** Bağlam penceresine sığacak son mesajları seçer (yaklaşık 3 karakter ≈ 1 token). */
function fitHistory(msgs: ChatMessage[], budgetTokens: number): LlmMessage[] {
  const out: LlmMessage[] = [];
  let used = 0;
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i]!;
    if (m.role !== 'user' && m.role !== 'assistant') continue;
    const cost = Math.ceil(m.content.length / 3) + 8;
    if (used + cost > budgetTokens) break;
    used += cost;
    out.unshift({ role: m.role, content: m.content });
  }
  return out;
}

const confirmDialog = (text: string) =>
  new Promise<boolean>((resolve) =>
    Alert.alert('Onay gerekiyor', text, [
      { text: 'İptal', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Onayla', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }),
  );

async function persist(role: ChatMessage['role'], content: string) {
  const cid = state.conversationId ?? (await DB.createConversation());
  const id = await DB.addMessage(cid, { role, content });
  set({ conversationId: cid, messages: [...state.messages, { id, role, content, createdAt: Date.now() }] });
  return cid;
}

export async function sendText(raw: string): Promise<void> {
  const text = raw.trim();
  if (!text || busy) return;
  if (!isLlmLoaded()) {
    set({ error: 'Yapay zekâ modeli yüklü değil. Model yönetimi ekranından bir model indirin veya yükleyin.' });
    return;
  }
  busy = true;
  userStopped = false;
  set({ error: null });
  await TTS.stopSpeaking();
  try {
    const firstMessage = state.messages.length === 0;
    const cid = await persist('user', text);
    if (firstMessage) {
      await DB.renameConversation(cid, text);
      set({ conversations: await DB.listConversations() });
    }
    setStatus('thinking');

    const lowPower = await Battery.isLowPowerModeEnabledAsync().catch(() => false);
    const ctxText = await DB.relevantContext(text);
    const history = fitHistory(state.messages.slice(0, -1), state.settings.contextSize - 900);
    const msgs: LlmMessage[] = [{ role: 'system', content: systemPrompt(ctxText) }, ...history, { role: 'user', content: text }];

    let finalText = '';
    const toolLines: string[] = [];
    let lastFlush = 0;
    let acc = '';
    for (let round = 0; round < 3; round++) {
      acc = '';
      const res = await generate(msgs, {
        tools: round < 2 ? toolSpecs : undefined,
        maxTokens: lowPower ? 256 : 512,
        onToken: (piece) => {
          acc += piece;
          const t = Date.now();
          if (t - lastFlush > 60) { lastFlush = t; set({ streaming: stripThink(acc) }); }
        },
      });
      set({ tokensPerSecond: res.tokensPerSecond });
      if (userStopped) { finalText = stripThink(res.text || acc); break; }
      if (res.toolCalls.length === 0) { finalText = stripThink(res.text || acc); break; }
      msgs.push({
        role: 'assistant', content: res.text,
        tool_calls: res.toolCalls.map((tc, i) => ({ id: tc.id ?? `call_${round}_${i}`, type: 'function', function: { name: tc.name, arguments: tc.args } })),
      });
      for (const [i, tc] of res.toolCalls.entries()) {
        const r = await executeToolCall(tc.name, tc.args, confirmDialog);
        toolLines.push(r.message);
        await persist('tool', `${r.ok ? '✓' : '✕'} ${r.message}`);
        msgs.push({ role: 'tool', tool_call_id: tc.id ?? `call_${round}_${i}`, content: r.message });
      }
      set({ streaming: '' });
    }
    if (!finalText && toolLines.length) finalText = toolLines.join('\n');
    set({ streaming: '' });
    if (finalText) await persist('assistant', finalText);

    // Çok yavaş üretim: kullanıcıya daha küçük model öner
    slowCount = state.tokensPerSecond > 0 && state.tokensPerSecond < 1.5 ? slowCount + 1 : 0;
    if (slowCount >= 2) {
      const smaller = loadedLlmId() ? nextSmallerLlm(loadedLlmId()!) : null;
      if (smaller) set({ error: `Yanıtlar çok yavaş (${state.tokensPerSecond.toFixed(1)} jeton/sn). ${smaller.name} modeli daha akıcı olabilir.` });
    }

    if (finalText && state.settings.autoSpeak && !userStopped && (await ensureTts())) {
      setStatus('speaking');
      await TTS.speak(finalText, { speed: state.settings.speechRate, onLevel: (l) => { levelValue.value = l; } });
    }
  } catch (e) {
    set({ error: humanError(e), streaming: '' });
  } finally {
    busy = false;
    levelValue.value = 0;
    idle();
  }
}

// ---------- Ses ----------
export async function toggleMic(): Promise<void> {
  if (STT.isRecording()) return finishListening();
  if (busy && state.status !== 'speaking') return;
  await TTS.stopSpeaking(); // mikrofon ve seslendirme çakışmasın
  if (!(await ensureStt())) return;
  try {
    set({ error: null });
    await STT.startListening({
      onLevel: (l) => { levelValue.value = l; },
      onAutoStop: () => { void finishListening(); },
      autoStopOnSilence: state.settings.autoStopOnSilence,
    });
    setStatus('listening');
  } catch (e) {
    set({ error: humanError(e) });
    idle();
  }
}

async function finishListening(): Promise<void> {
  if (!STT.isRecording()) return;
  setStatus('transcribing', 'Konuşmanız metne çevriliyor…');
  levelValue.value = 0;
  try {
    const text = await STT.stopAndTranscribe();
    if (!text) { set({ error: 'Ses anlaşılamadı. Tekrar deneyin.' }); idle(); return; }
    await sendText(text);
  } catch (e) {
    set({ error: humanError(e) });
    idle();
  }
}

export async function stopAll(): Promise<void> {
  userStopped = true;
  await stopGeneration();
  await TTS.stopSpeaking();
  if (STT.isRecording()) await STT.cancelListening();
  levelValue.value = 0;
  set({ streaming: '' });
  if (!busy) idle();
}

export async function stopSpeakingOnly(): Promise<void> {
  await TTS.stopSpeaking();
}

// ---------- Hafıza ve sıfırlama ----------
export async function wipeAll(): Promise<void> {
  await stopAll();
  await DB.wipeEverything();
  set({ messages: [], conversations: [], conversationId: null });
}

export const dismissError = () => set({ error: null });

// ---------- Arka plan: bellek ve pil tasarrufu ----------
let bgTimer: ReturnType<typeof setTimeout> | null = null;
let unloadedByBackground = false;
AppState.addEventListener('change', (s) => {
  if (s === 'active') {
    if (bgTimer) { clearTimeout(bgTimer); bgTimer = null; }
    if (unloadedByBackground) { unloadedByBackground = false; void autoLoadLlm(); }
  } else if (state.settings.unloadInBackground && s === 'background') {
    bgTimer = setTimeout(async () => {
      if (busy) return;
      await unloadAll();
      unloadedByBackground = true;
    }, 90_000);
  }
});

export { llmUsesGpu };
