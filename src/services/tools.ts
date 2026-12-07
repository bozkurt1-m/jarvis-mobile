import { Linking, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Calendar from 'expo-calendar';
import * as Battery from 'expo-battery';
import * as FS from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as DB from '../db/db';
import { fmtBytes, fmtDate } from './format';
import type { ToolSpec } from './llm';

type Json = Record<string, unknown>;
export interface ToolResult { ok: boolean; message: string }
type Validation<T> = { ok: true; value: T } | { ok: false; error: string };

interface ToolDef<T = Json> {
  name: string;
  description: string;
  parameters: Json;
  /** Hassas işlemlerde çalıştırmadan önce kullanıcıdan onay istenir. */
  sensitive: boolean;
  validate: (args: Json) => Validation<T>;
  confirmText?: (v: T) => string;
  run: (v: T) => Promise<ToolResult>;
}

// ---------- Doğrulama yardımcıları ----------
const str = (v: unknown, max: number, required = true): Validation<string> => {
  if (typeof v !== 'string' || (required && !v.trim())) return { ok: false, error: 'Metin değeri eksik veya geçersiz.' };
  if (v.length > max) return { ok: false, error: `Metin en fazla ${max} karakter olabilir.` };
  return { ok: true, value: v.trim() };
};
const int = (v: unknown, min: number, max: number): Validation<number> => {
  const n = typeof v === 'string' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) return { ok: false, error: `Sayı ${min} ile ${max} arasında bir tam sayı olmalı.` };
  return { ok: true, value: n };
};
const date = (v: unknown): Validation<Date> => {
  if (typeof v !== 'string') return { ok: false, error: 'Tarih eksik.' };
  const d = new Date(v);
  return isNaN(d.getTime()) ? { ok: false, error: 'Tarih biçimi geçersiz (ISO 8601 bekleniyor).' } : { ok: true, value: d };
};
const fail = (error: string): Validation<never> => ({ ok: false, error });

// ---------- Bildirim altyapısı ----------
export async function initNotifications(): Promise<void> {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('jarvis', { name: 'JARVIS hatırlatıcıları', importance: Notifications.AndroidImportance.HIGH });
  }
}
async function ensureNotifPermission(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}
export async function cancelReminderNotification(id: string | null) {
  if (id) await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
}
export async function scheduleReminder(title: string, when: Date): Promise<ToolResult> {
  if (when.getTime() <= Date.now() + 5000) return { ok: false, message: 'Hatırlatıcı zamanı gelecekte olmalı.' };
  if (!(await ensureNotifPermission())) return { ok: false, message: 'Bildirim izni verilmedi. Telefon ayarlarından JARVIS için bildirimlere izin verin.' };
  const nid = await Notifications.scheduleNotificationAsync({
    content: { title: 'JARVIS hatırlatıcı', body: title },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: 'jarvis' },
  });
  await DB.addReminder(title, when.getTime(), nid);
  return { ok: true, message: `Hatırlatıcı kuruldu: "${title}" — ${fmtDate(when.getTime())}.` };
}

// ---------- Araç tanımları ----------
const obj = (properties: Json, required: string[] = []): Json => ({ type: 'object', properties, required });

const TOOLS: ToolDef<any>[] = [
  {
    name: 'save_memory',
    description: 'Kullanıcının hatırlanmasını istediği bir tercihi veya bilgiyi kalıcı hafızaya kaydeder.',
    parameters: obj({ kind: { type: 'string', enum: ['preference', 'fact'] }, content: { type: 'string' } }, ['kind', 'content']),
    sensitive: false,
    validate: (a) => {
      if (a.kind !== 'preference' && a.kind !== 'fact') return fail('Tür "preference" veya "fact" olmalı.');
      const c = str(a.content, 300);
      return c.ok ? { ok: true, value: { kind: a.kind, content: c.value } } : c;
    },
    run: async (v) => {
      await DB.addMemory(v.kind, v.content);
      return { ok: true, message: `Hafızaya kaydedildi: "${v.content}"` };
    },
  },
  {
    name: 'create_note',
    description: 'Yeni bir not oluşturur.',
    parameters: obj({ title: { type: 'string' }, body: { type: 'string' } }, ['body']),
    sensitive: false,
    validate: (a) => {
      const b = str(a.body, 4000);
      if (!b.ok) return b;
      const t = a.title == null ? { ok: true as const, value: '' } : str(a.title, 80, false);
      return t.ok ? { ok: true, value: { title: t.value || b.value.slice(0, 40), body: b.value } } : t;
    },
    run: async (v) => {
      await DB.addNote(v.title, v.body);
      return { ok: true, message: `Not oluşturuldu: "${v.title}"` };
    },
  },
  {
    name: 'list_notes',
    description: 'Kayıtlı notları listeler.',
    parameters: obj({ limit: { type: 'integer' } }),
    sensitive: false,
    validate: (a) => {
      if (a.limit == null) return { ok: true, value: { limit: 5 } };
      const n = int(a.limit, 1, 20);
      return n.ok ? { ok: true, value: { limit: n.value } } : n;
    },
    run: async (v) => {
      const notes = await DB.listNotes(v.limit);
      return { ok: true, message: notes.length ? notes.map((n) => `• ${n.title}: ${n.body.slice(0, 120)}`).join('\n') : 'Kayıtlı not yok.' };
    },
  },
  {
    name: 'create_task',
    description: 'Görev listesine yeni bir görev ekler. İsteğe bağlı bitiş zamanı ISO 8601 biçiminde verilir.',
    parameters: obj({ title: { type: 'string' }, due_iso: { type: 'string' } }, ['title']),
    sensitive: false,
    validate: (a) => {
      const t = str(a.title, 160);
      if (!t.ok) return t;
      if (a.due_iso == null) return { ok: true, value: { title: t.value, due: null } };
      const d = date(a.due_iso);
      return d.ok ? { ok: true, value: { title: t.value, due: d.value.getTime() } } : d;
    },
    run: async (v) => {
      await DB.addTask(v.title, v.due);
      return { ok: true, message: `Görev eklendi: "${v.title}"` };
    },
  },
  {
    name: 'list_tasks',
    description: 'Açık görevleri listeler.',
    parameters: obj({}),
    sensitive: false,
    validate: () => ({ ok: true, value: {} }),
    run: async () => {
      const open = (await DB.listTasks()).filter((t) => !t.done);
      return { ok: true, message: open.length ? open.map((t) => `• ${t.title}${t.dueAt ? ` (${fmtDate(t.dueAt)})` : ''}`).join('\n') : 'Açık görev yok.' };
    },
  },
  {
    name: 'create_reminder',
    description: 'Belirtilen zamanda bildirim gönderecek bir hatırlatıcı kurar. Ya minutes_from_now ya da datetime_iso verilmelidir.',
    parameters: obj({ title: { type: 'string' }, minutes_from_now: { type: 'integer' }, datetime_iso: { type: 'string' } }, ['title']),
    sensitive: false,
    validate: (a) => {
      const t = str(a.title, 160);
      if (!t.ok) return t;
      if (a.minutes_from_now != null) {
        const m = int(a.minutes_from_now, 1, 60 * 24 * 365);
        return m.ok ? { ok: true, value: { title: t.value, when: new Date(Date.now() + m.value * 60000) } } : m;
      }
      const d = date(a.datetime_iso);
      return d.ok ? { ok: true, value: { title: t.value, when: d.value } } : fail('Hatırlatıcı için süre veya tarih gerekli.');
    },
    run: (v) => scheduleReminder(v.title, v.when),
  },
  {
    name: 'send_notification',
    description: 'Hemen bir yerel bildirim gösterir.',
    parameters: obj({ title: { type: 'string' }, body: { type: 'string' } }, ['body']),
    sensitive: false,
    validate: (a) => {
      const b = str(a.body, 200);
      if (!b.ok) return b;
      const t = a.title == null ? { ok: true as const, value: 'JARVIS' } : str(a.title, 60);
      return t.ok ? { ok: true, value: { title: t.value, body: b.value } } : t;
    },
    run: async (v) => {
      if (!(await ensureNotifPermission())) return { ok: false, message: 'Bildirim izni verilmedi.' };
      await Notifications.scheduleNotificationAsync({ content: { title: v.title, body: v.body }, trigger: null });
      return { ok: true, message: 'Bildirim gönderildi.' };
    },
  },
  {
    name: 'set_alarm',
    description: 'Telefonun saat uygulamasında alarm kurar (yalnızca Android).',
    parameters: obj({ hour: { type: 'integer' }, minute: { type: 'integer' }, label: { type: 'string' } }, ['hour', 'minute']),
    sensitive: true,
    validate: (a) => {
      const h = int(a.hour, 0, 23);
      if (!h.ok) return h;
      const m = int(a.minute, 0, 59);
      if (!m.ok) return m;
      return { ok: true, value: { hour: h.value, minute: m.value, label: typeof a.label === 'string' ? a.label.slice(0, 60) : 'JARVIS' } };
    },
    confirmText: (v) => `${String(v.hour).padStart(2, '0')}:${String(v.minute).padStart(2, '0')} için alarm kurulsun mu?`,
    run: async (v) => {
      if (Platform.OS !== 'android') {
        return { ok: false, message: 'iOS, uygulamaların alarm kurmasına izin vermiyor. İsterseniz aynı saate bir hatırlatıcı kurabilirim.' };
      }
      await IntentLauncher.startActivityAsync('android.intent.action.SET_ALARM', {
        extra: { 'android.intent.extra.alarm.HOUR': v.hour, 'android.intent.extra.alarm.MINUTES': v.minute, 'android.intent.extra.alarm.MESSAGE': v.label, 'android.intent.extra.alarm.SKIP_UI': true },
      });
      return { ok: true, message: `Alarm kuruldu: ${String(v.hour).padStart(2, '0')}:${String(v.minute).padStart(2, '0')}` };
    },
  },
  {
    name: 'set_timer',
    description: 'Telefonun saat uygulamasında zamanlayıcı kurar (yalnızca Android).',
    parameters: obj({ seconds: { type: 'integer' }, label: { type: 'string' } }, ['seconds']),
    sensitive: true,
    validate: (a) => {
      const s = int(a.seconds, 1, 24 * 3600);
      return s.ok ? { ok: true, value: { seconds: s.value, label: typeof a.label === 'string' ? a.label.slice(0, 60) : 'JARVIS' } } : s;
    },
    confirmText: (v) => `${Math.round(v.seconds / 60 * 10) / 10} dakikalık zamanlayıcı kurulsun mu?`,
    run: async (v) => {
      if (Platform.OS !== 'android') {
        return { ok: false, message: 'iOS, uygulamaların zamanlayıcı kurmasına izin vermiyor. İsterseniz süre dolunca bildirim gönderen bir hatırlatıcı kurabilirim.' };
      }
      await IntentLauncher.startActivityAsync('android.intent.action.SET_TIMER', {
        extra: { 'android.intent.extra.alarm.LENGTH': v.seconds, 'android.intent.extra.alarm.MESSAGE': v.label, 'android.intent.extra.alarm.SKIP_UI': true },
      });
      return { ok: true, message: 'Zamanlayıcı kuruldu.' };
    },
  },
  {
    name: 'create_calendar_event',
    description: 'Takvime etkinlik ekler. Başlangıç zamanı ISO 8601 biçiminde verilir.',
    parameters: obj({ title: { type: 'string' }, start_iso: { type: 'string' }, duration_minutes: { type: 'integer' }, notes: { type: 'string' } }, ['title', 'start_iso']),
    sensitive: true,
    validate: (a) => {
      const t = str(a.title, 120);
      if (!t.ok) return t;
      const s = date(a.start_iso);
      if (!s.ok) return s;
      const dur = a.duration_minutes == null ? { ok: true as const, value: 60 } : int(a.duration_minutes, 5, 24 * 60);
      if (!dur.ok) return dur;
      return { ok: true, value: { title: t.value, start: s.value, durationMin: dur.value, notes: typeof a.notes === 'string' ? a.notes.slice(0, 500) : '' } };
    },
    confirmText: (v) => `"${v.title}" etkinliği ${fmtDate(v.start.getTime())} için takvime eklensin mi?`,
    run: async (v) => {
      const perm = await Calendar.requestCalendarPermissionsAsync();
      if (!perm.granted) return { ok: false, message: 'Takvim izni verilmedi.' };
      const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
      const target = cals.find((c) => c.allowsModifications && c.isPrimary) ?? cals.find((c) => c.allowsModifications);
      if (!target) return { ok: false, message: 'Yazılabilir bir takvim bulunamadı.' };
      await Calendar.createEventAsync(target.id, {
        title: v.title,
        startDate: v.start,
        endDate: new Date(v.start.getTime() + v.durationMin * 60000),
        notes: v.notes,
      });
      return { ok: true, message: `Takvime eklendi: "${v.title}" — ${fmtDate(v.start.getTime())}` };
    },
  },
  {
    name: 'list_calendar_events',
    description: 'Önümüzdeki günlerdeki takvim etkinliklerini listeler.',
    parameters: obj({ days: { type: 'integer' } }),
    sensitive: false,
    validate: (a) => {
      if (a.days == null) return { ok: true, value: { days: 3 } };
      const d = int(a.days, 1, 30);
      return d.ok ? { ok: true, value: { days: d.value } } : d;
    },
    run: async (v) => {
      const perm = await Calendar.requestCalendarPermissionsAsync();
      if (!perm.granted) return { ok: false, message: 'Takvim izni verilmedi.' };
      const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
      const events = await Calendar.getEventsAsync(cals.map((c) => c.id), new Date(), new Date(Date.now() + v.days * 86400000));
      events.sort((x, y) => new Date(x.startDate).getTime() - new Date(y.startDate).getTime());
      return { ok: true, message: events.length ? events.slice(0, 10).map((e) => `• ${fmtDate(new Date(e.startDate).getTime())} — ${e.title}`).join('\n') : 'Bu aralıkta etkinlik yok.' };
    },
  },
  {
    name: 'open_app',
    description: 'Desteklenen bir sistem uygulamasını açar: settings, maps, calendar veya clock.',
    parameters: obj({ target: { type: 'string', enum: ['settings', 'maps', 'calendar', 'clock'] } }, ['target']),
    sensitive: true,
    validate: (a) => (['settings', 'maps', 'calendar', 'clock'].includes(a.target as string) ? { ok: true, value: { target: a.target as string } } : fail('Desteklenmeyen uygulama.')),
    confirmText: (v) => ({ settings: 'Telefon ayarları', maps: 'Harita', calendar: 'Takvim', clock: 'Saat' } as Record<string, string>)[v.target] + ' uygulaması açılsın mı?',
    run: async (v) => {
      try {
        if (v.target === 'settings') await Linking.openSettings();
        else if (v.target === 'maps') await Linking.openURL(Platform.OS === 'ios' ? 'maps://' : 'geo:0,0');
        else if (v.target === 'calendar') await Linking.openURL(Platform.OS === 'ios' ? 'calshow://' : 'content://com.android.calendar/time/');
        else if (Platform.OS === 'android') await IntentLauncher.startActivityAsync('android.intent.action.SHOW_ALARMS');
        else return { ok: false, message: 'iOS saat uygulamasının doğrudan açılmasına izin vermiyor.' };
        return { ok: true, message: 'Uygulama açıldı.' };
      } catch {
        return { ok: false, message: 'Bu uygulama cihazda açılamadı.' };
      }
    },
  },
  {
    name: 'get_storage_info',
    description: 'Cihazın depolama kapasitesini ve boş alanını gösterir.',
    parameters: obj({}),
    sensitive: false,
    validate: () => ({ ok: true, value: {} }),
    run: async () => {
      const [free, total] = await Promise.all([FS.getFreeDiskStorageAsync(), FS.getTotalDiskCapacityAsync()]);
      return { ok: true, message: `Depolama: ${fmtBytes(total)} toplam, ${fmtBytes(free)} boş.` };
    },
  },
  {
    name: 'get_battery_info',
    description: 'Pil seviyesini ve şarj durumunu gösterir.',
    parameters: obj({}),
    sensitive: false,
    validate: () => ({ ok: true, value: {} }),
    run: async () => {
      const [lvl, state, low] = await Promise.all([Battery.getBatteryLevelAsync(), Battery.getBatteryStateAsync(), Battery.isLowPowerModeEnabledAsync().catch(() => false)]);
      const st = state === Battery.BatteryState.CHARGING ? 'şarj oluyor' : state === Battery.BatteryState.FULL ? 'dolu' : state === Battery.BatteryState.UNPLUGGED ? 'şarjda değil' : 'bilinmiyor';
      return { ok: true, message: `Pil: %${Math.round(lvl * 100)} (${st})${low ? ', düşük güç modu açık' : ''}.` };
    },
  },
];

export const toolSpecs: ToolSpec[] = TOOLS.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));

/**
 * Modelin ürettiği araç çağrısını çalıştırır. Yalnızca yukarıdaki tanımlı araçlar çalışır;
 * bilinmeyen araç, geçersiz argüman veya reddedilen onay işlemi çalıştırılmaz.
 */
export async function executeToolCall(
  name: string,
  rawArgs: string,
  confirm: (text: string) => Promise<boolean>,
): Promise<ToolResult> {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return { ok: false, message: `Bilinmeyen işlem reddedildi: ${name}` };
  let args: Json;
  try {
    const parsed: unknown = rawArgs ? JSON.parse(rawArgs) : {};
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error();
    args = parsed as Json;
  } catch {
    return { ok: false, message: 'İşlem bilgileri okunamadı; istek reddedildi.' };
  }
  const v = tool.validate(args);
  if (!v.ok) return { ok: false, message: `Geçersiz istek: ${v.error}` };
  if (tool.sensitive) {
    const okToRun = await confirm(tool.confirmText ? tool.confirmText(v.value) : `${tool.name} işlemi yapılsın mı?`);
    if (!okToRun) return { ok: false, message: 'İşlem kullanıcı tarafından iptal edildi.' };
  }
  try {
    return await tool.run(v.value);
  } catch (e) {
    return { ok: false, message: `İşlem yapılamadı: ${(e as Error).message}` };
  }
}
