import * as SQLite from 'expo-sqlite';
import { DEFAULT_SETTINGS, type ChatMessage, type Settings } from '../types';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const d = await SQLite.openDatabaseAsync('jarvis.db');
      await d.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS conversations (
          id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL,
          created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS messages (
          id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id INTEGER NOT NULL,
          role TEXT NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL,
          FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE);
        CREATE INDEX IF NOT EXISTS idx_msg_conv ON messages(conversation_id, id);
        CREATE TABLE IF NOT EXISTS memories (
          id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL,
          content TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS notes (
          id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, body TEXT NOT NULL,
          created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS tasks (
          id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0,
          due_at INTEGER, created_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS reminders (
          id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, fire_at INTEGER NOT NULL,
          notification_id TEXT, created_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS models (
          id TEXT PRIMARY KEY, path TEXT NOT NULL, size INTEGER NOT NULL, installed_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS load_log (
          id INTEGER PRIMARY KEY AUTOINCREMENT, model_id TEXT NOT NULL, ok INTEGER NOT NULL,
          detail TEXT, created_at INTEGER NOT NULL);
      `);
      return d;
    })();
  }
  return dbPromise;
}

const now = () => Date.now();

// ---------- Anahtar/değer & ayarlar ----------
export async function kvGet(key: string): Promise<string | null> {
  const d = await getDb();
  const r = await d.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key);
  return r?.value ?? null;
}
export async function kvSet(key: string, value: string) {
  const d = await getDb();
  await d.runAsync('INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, value);
}
export async function kvDel(key: string) {
  const d = await getDb();
  await d.runAsync('DELETE FROM kv WHERE key = ?', key);
}
export async function loadSettings(): Promise<Settings> {
  const raw = await kvGet('settings');
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}
export const saveSettings = (s: Settings) => kvSet('settings', JSON.stringify(s));

// ---------- Kurulu modeller ve yükleme günlüğü ----------
export interface InstalledModel { id: string; path: string; size: number; installedAt: number }
export async function listInstalled(): Promise<InstalledModel[]> {
  const d = await getDb();
  const rows = await d.getAllAsync<{ id: string; path: string; size: number; installed_at: number }>('SELECT * FROM models');
  return rows.map((r) => ({ id: r.id, path: r.path, size: r.size, installedAt: r.installed_at }));
}
export async function markInstalled(id: string, path: string, size: number) {
  const d = await getDb();
  await d.runAsync('INSERT OR REPLACE INTO models(id,path,size,installed_at) VALUES(?,?,?,?)', id, path, size, now());
}
export async function unmarkInstalled(id: string) {
  const d = await getDb();
  await d.runAsync('DELETE FROM models WHERE id = ?', id);
}
export async function logLoad(modelId: string, ok: boolean, detail?: string) {
  const d = await getDb();
  await d.runAsync('INSERT INTO load_log(model_id,ok,detail,created_at) VALUES(?,?,?,?)', modelId, ok ? 1 : 0, detail ?? null, now());
}
/** Bu cihazda daha önce yüklenemeyen modeller (son başarılı yüklemeden sonra hatalı olanlar). */
export async function failedModelIds(): Promise<Set<string>> {
  const d = await getDb();
  const rows = await d.getAllAsync<{ model_id: string; ok: number }>('SELECT model_id, ok FROM load_log ORDER BY id ASC');
  const last = new Map<string, boolean>();
  for (const r of rows) last.set(r.model_id, r.ok === 1);
  return new Set([...last.entries()].filter(([, ok]) => !ok).map(([id]) => id));
}

// ---------- Sohbetler ----------
export interface Conversation { id: number; title: string; updatedAt: number }
export async function createConversation(title = 'Yeni sohbet'): Promise<number> {
  const d = await getDb();
  const r = await d.runAsync('INSERT INTO conversations(title,created_at,updated_at) VALUES(?,?,?)', title, now(), now());
  return r.lastInsertRowId;
}
export async function listConversations(): Promise<Conversation[]> {
  const d = await getDb();
  const rows = await d.getAllAsync<{ id: number; title: string; updated_at: number }>('SELECT id,title,updated_at FROM conversations ORDER BY updated_at DESC LIMIT 100');
  return rows.map((r) => ({ id: r.id, title: r.title, updatedAt: r.updated_at }));
}
export async function renameConversation(id: number, title: string) {
  const d = await getDb();
  await d.runAsync('UPDATE conversations SET title=? WHERE id=?', title.slice(0, 60), id);
}
export async function deleteConversation(id: number) {
  const d = await getDb();
  await d.runAsync('DELETE FROM messages WHERE conversation_id=?', id);
  await d.runAsync('DELETE FROM conversations WHERE id=?', id);
}
export async function addMessage(conversationId: number, m: ChatMessage): Promise<number> {
  const d = await getDb();
  const r = await d.runAsync('INSERT INTO messages(conversation_id,role,content,created_at) VALUES(?,?,?,?)', conversationId, m.role, m.content, now());
  await d.runAsync('UPDATE conversations SET updated_at=? WHERE id=?', now(), conversationId);
  return r.lastInsertRowId;
}
export async function getMessages(conversationId: number): Promise<ChatMessage[]> {
  const d = await getDb();
  const rows = await d.getAllAsync<{ id: number; role: ChatMessage['role']; content: string; created_at: number }>(
    'SELECT id,role,content,created_at FROM messages WHERE conversation_id=? ORDER BY id ASC', conversationId);
  return rows.map((r) => ({ id: r.id, role: r.role, content: r.content, createdAt: r.created_at }));
}

// ---------- Hafıza (tercihler & bilgiler) ----------
export type MemoryKind = 'preference' | 'fact';
export interface Memory { id: number; kind: MemoryKind; content: string; updatedAt: number }
export async function listMemories(): Promise<Memory[]> {
  const d = await getDb();
  const rows = await d.getAllAsync<{ id: number; kind: MemoryKind; content: string; updated_at: number }>('SELECT id,kind,content,updated_at FROM memories ORDER BY updated_at DESC');
  return rows.map((r) => ({ id: r.id, kind: r.kind, content: r.content, updatedAt: r.updated_at }));
}
export async function addMemory(kind: MemoryKind, content: string): Promise<number> {
  const d = await getDb();
  const r = await d.runAsync('INSERT INTO memories(kind,content,created_at,updated_at) VALUES(?,?,?,?)', kind, content.trim(), now(), now());
  return r.lastInsertRowId;
}
export async function updateMemory(id: number, content: string) {
  const d = await getDb();
  await d.runAsync('UPDATE memories SET content=?, updated_at=? WHERE id=?', content.trim(), now(), id);
}
export async function deleteMemory(id: number) {
  const d = await getDb();
  await d.runAsync('DELETE FROM memories WHERE id=?', id);
}

// ---------- Notlar ----------
export interface Note { id: number; title: string; body: string; updatedAt: number }
export async function listNotes(limit = 100): Promise<Note[]> {
  const d = await getDb();
  const rows = await d.getAllAsync<{ id: number; title: string; body: string; updated_at: number }>('SELECT id,title,body,updated_at FROM notes ORDER BY updated_at DESC LIMIT ?', limit);
  return rows.map((r) => ({ id: r.id, title: r.title, body: r.body, updatedAt: r.updated_at }));
}
export async function addNote(title: string, body: string): Promise<number> {
  const d = await getDb();
  const r = await d.runAsync('INSERT INTO notes(title,body,created_at,updated_at) VALUES(?,?,?,?)', title.trim() || 'Not', body.trim(), now(), now());
  return r.lastInsertRowId;
}
export async function updateNote(id: number, title: string, body: string) {
  const d = await getDb();
  await d.runAsync('UPDATE notes SET title=?, body=?, updated_at=? WHERE id=?', title.trim() || 'Not', body.trim(), now(), id);
}
export async function deleteNote(id: number) {
  const d = await getDb();
  await d.runAsync('DELETE FROM notes WHERE id=?', id);
}

// ---------- Görevler ----------
export interface Task { id: number; title: string; done: boolean; dueAt: number | null }
export async function listTasks(): Promise<Task[]> {
  const d = await getDb();
  const rows = await d.getAllAsync<{ id: number; title: string; done: number; due_at: number | null }>('SELECT id,title,done,due_at FROM tasks ORDER BY done ASC, id DESC');
  return rows.map((r) => ({ id: r.id, title: r.title, done: r.done === 1, dueAt: r.due_at }));
}
export async function addTask(title: string, dueAt: number | null = null): Promise<number> {
  const d = await getDb();
  const r = await d.runAsync('INSERT INTO tasks(title,done,due_at,created_at) VALUES(?,?,?,?)', title.trim(), 0, dueAt, now());
  return r.lastInsertRowId;
}
export async function setTaskDone(id: number, done: boolean) {
  const d = await getDb();
  await d.runAsync('UPDATE tasks SET done=? WHERE id=?', done ? 1 : 0, id);
}
export async function deleteTask(id: number) {
  const d = await getDb();
  await d.runAsync('DELETE FROM tasks WHERE id=?', id);
}

// ---------- Hatırlatıcılar ----------
export interface Reminder { id: number; title: string; fireAt: number; notificationId: string | null }
export async function listReminders(): Promise<Reminder[]> {
  const d = await getDb();
  const rows = await d.getAllAsync<{ id: number; title: string; fire_at: number; notification_id: string | null }>('SELECT id,title,fire_at,notification_id FROM reminders ORDER BY fire_at ASC');
  return rows.map((r) => ({ id: r.id, title: r.title, fireAt: r.fire_at, notificationId: r.notification_id }));
}
export async function addReminder(title: string, fireAt: number, notificationId: string | null): Promise<number> {
  const d = await getDb();
  const r = await d.runAsync('INSERT INTO reminders(title,fire_at,notification_id,created_at) VALUES(?,?,?,?)', title.trim(), fireAt, notificationId, now());
  return r.lastInsertRowId;
}
export async function deleteReminder(id: number) {
  const d = await getDb();
  await d.runAsync('DELETE FROM reminders WHERE id=?', id);
}

// ---------- Her şeyi silme ----------
export async function wipeEverything() {
  const d = await getDb();
  await d.execAsync('DELETE FROM messages; DELETE FROM conversations; DELETE FROM memories; DELETE FROM notes; DELETE FROM tasks; DELETE FROM reminders; DELETE FROM load_log;');
}

// ---------- İlgili bağlamı seçme ----------
const STOP = new Set(['ve', 'bir', 'bu', 'şu', 'da', 'de', 'mi', 'mı', 'mu', 'mü', 'ne', 'ben', 'sen', 'için', 'ile', 'çok', 'gibi', 'olan', 'var', 'yok']);
const tokens = (s: string) =>
  s.toLocaleLowerCase('tr').split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 2 && !STOP.has(t));
const stem = (t: string) => t.slice(0, Math.max(4, t.length - 3)); // Türkçe ekler için kaba kök

function score(query: Set<string>, text: string): number {
  let s = 0;
  for (const t of tokens(text)) if (query.has(stem(t))) s++;
  return s;
}

/**
 * Tüm geçmişi modele göndermek yerine yalnızca ilgili hafıza/not/görevleri seçer.
 * Tercihler her zaman eklenir (kısa oldukları için), diğerleri ilgi puanına göre.
 */
export async function relevantContext(query: string, budgetChars = 900): Promise<string> {
  const q = new Set(tokens(query).map(stem));
  const [mem, notes, tasks] = await Promise.all([listMemories(), listNotes(200), listTasks()]);
  const lines: string[] = [];
  let used = 0;
  const push = (line: string) => {
    if (used + line.length > budgetChars) return false;
    lines.push(line);
    used += line.length;
    return true;
  };
  for (const m of mem.filter((x) => x.kind === 'preference')) push(`- Tercih: ${m.content}`);
  const scored = [
    ...mem.filter((m) => m.kind === 'fact').map((m) => ({ s: score(q, m.content), line: `- Bilgi: ${m.content}` })),
    ...notes.map((n) => ({ s: score(q, `${n.title} ${n.body}`), line: `- Not "${n.title}": ${n.body.slice(0, 160)}` })),
    ...tasks.filter((t) => !t.done).map((t) => ({ s: score(q, t.title), line: `- Açık görev: ${t.title}` })),
  ]
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);
  for (const x of scored) if (!push(x.line)) break;
  return lines.join('\n');
}
