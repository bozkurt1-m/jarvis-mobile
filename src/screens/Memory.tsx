import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text } from 'react-native';
import * as DB from '../db/db';
import { Body, Button, Card, Empty, Field, H, Row } from '../components/ui';
import { fmtDate } from '../services/format';
import { useJarvis, wipeAll } from '../state/jarvis';
import { colors, fonts } from '../theme';

export function Memory() {
  const j = useJarvis();
  const [items, setItems] = useState<DB.Memory[]>([]);
  const [text, setText] = useState('');
  const [kind, setKind] = useState<DB.MemoryKind>('fact');
  const [editId, setEditId] = useState<number | null>(null);

  const load = useCallback(async () => setItems(await DB.listMemories()), []);
  useEffect(() => { void load(); }, [load, j.messages.length]);

  const save = async () => {
    if (!text.trim()) return;
    if (editId != null) await DB.updateMemory(editId, text);
    else await DB.addMemory(kind, text);
    setText(''); setEditId(null);
    await load();
  };

  const confirmWipe = () =>
    Alert.alert('Tüm veriler silinsin mi?', 'Konuşmalar, hafıza, notlar, görevler ve hatırlatıcılar kalıcı olarak silinir. Bu işlem geri alınamaz.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Hepsini sil', style: 'destructive', onPress: async () => { await wipeAll(); await load(); } },
    ]);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
      <Body dim>JARVIS'in sizi hatırlaması için sakladığı bilgiler yalnızca bu telefonda durur. Buradan görüntüleyebilir, düzenleyebilir veya silebilirsiniz.</Body>
      <Card>
        <Row style={{ gap: 8 }}>
          {(['fact', 'preference'] as const).map((k) => (
            <Pressable key={k} onPress={() => setKind(k)} accessibilityRole="radio" accessibilityState={{ selected: kind === k }}
              style={{ paddingVertical: 7, paddingHorizontal: 12, borderRadius: 99, borderWidth: 1, borderColor: kind === k ? colors.blue : colors.line }}>
              <Text style={{ color: kind === k ? colors.cyan : colors.dim, fontFamily: fonts.semi, fontSize: 13 }}>{k === 'fact' ? 'Bilgi' : 'Tercih'}</Text>
            </Pressable>
          ))}
        </Row>
        <Field placeholder={kind === 'fact' ? 'Örn: Kedimin adı Pamuk' : 'Örn: Kısa yanıtları tercih ederim'} value={text} onChangeText={setText} multiline />
        <Button label={editId != null ? 'Güncelle' : 'Hafızaya ekle'} onPress={() => void save()} />
      </Card>

      {items.length === 0 ? <Empty title="Hafıza boş" hint="JARVIS'e “şunu hatırla” diyebilir ya da buraya ekleyebilirsiniz." /> : null}
      {items.map((m) => (
        <Card key={m.id}>
          <Body dim style={{ fontSize: 12 }}>{m.kind === 'preference' ? 'Tercih' : 'Bilgi'} · {fmtDate(m.updatedAt)}</Body>
          <Body>{m.content}</Body>
          <Row>
            <Button label="Düzenle" kind="ghost" small onPress={() => { setEditId(m.id); setText(m.content); setKind(m.kind); }} />
            <Button label="Sil" kind="danger" small onPress={async () => { await DB.deleteMemory(m.id); await load(); }} />
          </Row>
        </Card>
      ))}

      <Card style={{ borderColor: colors.err }}>
        <H>Tüm verileri sil</H>
        <Body dim>{j.conversations.length} konuşma ve {items.length} hafıza kaydı silinecek. İndirilen modeller silinmez.</Body>
        <Button label="Hepsini sil" kind="danger" onPress={confirmWipe} />
      </Card>
    </ScrollView>
  );
}
