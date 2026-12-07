import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import * as DB from '../db/db';
import { Body, Button, Card, Empty, Field, Row } from '../components/ui';
import { cancelReminderNotification, scheduleReminder } from '../services/tools';
import { fmtDate } from '../services/format';
import { useJarvis } from '../state/jarvis';
import { colors, fonts, radius } from '../theme';

type Tab = 'notes' | 'tasks' | 'reminders';
const TABS: { key: Tab; label: string }[] = [{ key: 'notes', label: 'Notlar' }, { key: 'tasks', label: 'Görevler' }, { key: 'reminders', label: 'Hatırlatıcılar' }];

export function Notes() {
  const j = useJarvis();
  const [tab, setTab] = useState<Tab>('notes');
  const [notes, setNotes] = useState<DB.Note[]>([]);
  const [tasks, setTasks] = useState<DB.Task[]>([]);
  const [reminders, setReminders] = useState<DB.Reminder[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [minutes, setMinutes] = useState('30');
  const [editId, setEditId] = useState<number | null>(null);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    setNotes(await DB.listNotes());
    setTasks(await DB.listTasks());
    setReminders(await DB.listReminders());
  }, []);
  // Yapay zekâ araçla not/görev eklediğinde liste güncellensin
  useEffect(() => { void load(); }, [load, j.messages.length]);

  const addNote = async () => {
    if (!body.trim() && !title.trim()) return;
    if (editId != null) await DB.updateNote(editId, title, body);
    else await DB.addNote(title || body.slice(0, 40), body || title);
    setTitle(''); setBody(''); setEditId(null);
    await load();
  };
  const addTask = async () => {
    if (!title.trim()) return;
    await DB.addTask(title);
    setTitle('');
    await load();
  };
  const addReminder = async () => {
    const m = parseInt(minutes, 10);
    if (!title.trim() || !(m > 0)) { setMsg('Başlık yazın ve dakika olarak geçerli bir süre girin.'); return; }
    const r = await scheduleReminder(title, new Date(Date.now() + m * 60000));
    setMsg(r.message);
    if (r.ok) setTitle('');
    await load();
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
      <Row style={{ gap: 8, flexWrap: "wrap" }}>
        {TABS.map((t) => (
          <Pressable key={t.key} accessibilityRole="tab" accessibilityState={{ selected: tab === t.key }} onPress={() => { setTab(t.key); setMsg(''); setTitle(''); setBody(''); setEditId(null); }}
            style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 99, borderWidth: 1, borderColor: tab === t.key ? colors.blue : colors.line, backgroundColor: tab === t.key ? colors.panelHi : 'transparent' }}>
            <Text style={{ color: tab === t.key ? colors.cyan : colors.dim, fontFamily: fonts.semi, fontSize: 13 }}>{t.label}</Text>
          </Pressable>
        ))}
      </Row>

      {tab === 'notes' && (
        <>
          <Card>
            <Field placeholder="Başlık" value={title} onChangeText={setTitle} />
            <Field placeholder="Not metni" value={body} onChangeText={setBody} multiline style={{ minHeight: 80, textAlignVertical: 'top' }} />
            <Button label={editId != null ? 'Notu güncelle' : 'Not ekle'} onPress={() => void addNote()} />
          </Card>
          {notes.length === 0 ? <Empty title="Henüz not yok" hint="Buradan ekleyin ya da JARVIS'e “şunu not al” deyin." /> : null}
          {notes.map((n) => (
            <Card key={n.id}>
              <Text style={{ color: colors.text, fontFamily: fonts.semi, fontSize: 16 }}>{n.title}</Text>
              <Body>{n.body}</Body>
              <Body dim style={{ fontSize: 12 }}>{fmtDate(n.updatedAt)}</Body>
              <Row>
                <Button label="Düzenle" kind="ghost" small onPress={() => { setEditId(n.id); setTitle(n.title); setBody(n.body); }} />
                <Button label="Sil" kind="danger" small onPress={async () => { await DB.deleteNote(n.id); await load(); }} />
              </Row>
            </Card>
          ))}
        </>
      )}

      {tab === 'tasks' && (
        <>
          <Card>
            <Field placeholder="Yeni görev" value={title} onChangeText={setTitle} onSubmitEditing={() => void addTask()} />
            <Button label="Görev ekle" onPress={() => void addTask()} />
          </Card>
          {tasks.length === 0 ? <Empty title="Görev listesi boş" hint="Yapılacakları buraya ekleyin." /> : null}
          {tasks.map((t) => (
            <Row key={t.id} style={{ backgroundColor: colors.panel, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, padding: 12 }}>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: t.done }} accessibilityLabel={t.title} style={{ flex: 1, flexDirection: 'row', gap: 12, alignItems: 'center' }}
                onPress={async () => { await DB.setTaskDone(t.id, !t.done); await load(); }}>
                <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.blue, backgroundColor: t.done ? colors.blue : 'transparent' }} />
                <Text style={{ flex: 1, color: t.done ? colors.dim : colors.text, textDecorationLine: t.done ? 'line-through' : 'none', fontFamily: fonts.regular, fontSize: 15 }}>
                  {t.title}{t.dueAt ? `  ·  ${fmtDate(t.dueAt)}` : ''}
                </Text>
              </Pressable>
              <Button label="Sil" kind="danger" small onPress={async () => { await DB.deleteTask(t.id); await load(); }} />
            </Row>
          ))}
        </>
      )}

      {tab === 'reminders' && (
        <>
          <Card>
            <Field placeholder="Neyi hatırlatayım?" value={title} onChangeText={setTitle} />
            <Row>
              <Field style={{ width: 90 }} keyboardType="number-pad" value={minutes} onChangeText={setMinutes} accessibilityLabel="Dakika" />
              <Body dim>dakika sonra</Body>
            </Row>
            <Button label="Hatırlatıcı kur" onPress={() => void addReminder()} />
            {msg ? <Body dim>{msg}</Body> : null}
          </Card>
          {reminders.length === 0 ? <Empty title="Hatırlatıcı yok" hint="Bildirim olarak gelir; uygulama kapalıyken de çalışır." /> : null}
          {reminders.map((r) => (
            <Row key={r.id} style={{ backgroundColor: colors.panel, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, padding: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontFamily: fonts.semi, fontSize: 15 }}>{r.title}</Text>
                <Body dim style={{ fontSize: 12 }}>{fmtDate(r.fireAt)}{r.fireAt < Date.now() ? ' · geçti' : ''}</Body>
              </View>
              <Button label="İptal" kind="danger" small onPress={async () => { await cancelReminderNotification(r.notificationId); await DB.deleteReminder(r.id); await load(); }} />
            </Row>
          ))}
        </>
      )}
    </ScrollView>
  );
}
