import React, { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, Text, View } from 'react-native';
import { Icon } from '../components/Icons';
import { Body, Button, Empty, ErrorBanner, Field, Row } from '../components/ui';
import { deleteConversation, dismissError, newChat, openConversation, sendText, stopAll, toggleMic, useJarvis } from '../state/jarvis';
import { stripThink, fmtDate } from '../services/format';
import { colors, fonts, radius } from '../theme';
import type { ChatMessage } from '../types';

function Bubble({ m }: { m: ChatMessage }) {
  if (m.role === 'tool') {
    return (
      <View style={{ alignSelf: 'flex-start', borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8, maxWidth: '88%' }}>
        <Text style={{ color: colors.dim, fontFamily: fonts.regular, fontSize: 13 }}>{m.content}</Text>
      </View>
    );
  }
  const user = m.role === 'user';
  return (
    <View
      style={{
        alignSelf: user ? 'flex-end' : 'flex-start', maxWidth: '88%', borderRadius: radius.lg, paddingHorizontal: 14, paddingVertical: 10,
        backgroundColor: user ? colors.panelHi : colors.panel, borderWidth: 1, borderColor: user ? colors.blue : colors.line,
      }}
    >
      <Text selectable style={{ color: colors.text, fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 }}>{stripThink(m.content)}</Text>
    </View>
  );
}

export function Chat() {
  const j = useJarvis();
  const [text, setText] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const list = useRef<FlatList<ChatMessage>>(null);
  const working = j.status === 'thinking' || j.status === 'speaking' || j.status === 'transcribing';

  useEffect(() => {
    const t = setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [j.messages.length, j.streaming]);

  const submit = () => {
    const v = text;
    setText('');
    void sendText(v);
  };

  const data: ChatMessage[] = j.streaming ? [...j.messages, { role: 'assistant', content: j.streaming }] : j.messages;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Row style={{ padding: 12, justifyContent: 'space-between' }}>
        <Row>
          <Pressable accessibilityLabel="Sohbet geçmişi" onPress={() => setHistoryOpen(true)} style={{ padding: 8 }}>
            <Icon name="history" color={colors.cyan} />
          </Pressable>
          <Pressable accessibilityLabel="Yeni sohbet" onPress={() => void newChat()} style={{ padding: 8 }}>
            <Icon name="plus" color={colors.cyan} />
          </Pressable>
        </Row>
        {j.tokensPerSecond > 0 ? <Text style={{ color: colors.dim, fontFamily: fonts.regular, fontSize: 12 }}>{j.tokensPerSecond.toFixed(1)} jeton/sn</Text> : null}
      </Row>
      {j.error ? <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}><ErrorBanner text={j.error} onClose={dismissError} /></View> : null}

      <FlatList
        ref={list}
        data={data}
        keyExtractor={(m, i) => String(m.id ?? `s${i}`)}
        renderItem={({ item }) => <Bubble m={item} />}
        contentContainerStyle={{ padding: 12, gap: 10, flexGrow: 1 }}
        ListEmptyComponent={<Empty title="Merhaba, ben JARVIS" hint={j.loaded.llm ? 'Yazın ya da mikrofona dokunup konuşun. Her şey bu telefonda işlenir.' : 'Sohbet için önce Model yönetiminden bir model indirin.'} />}
        ListFooterComponent={<>{j.status === 'thinking' && !j.streaming ? <Body dim>Düşünüyor…</Body> : null}</>}
      />

      <Row style={{ padding: 12, alignItems: 'flex-end' }}>
        <Field
          style={{ flex: 1, maxHeight: 120 }}
          value={text}
          onChangeText={setText}
          placeholder="JARVIS'e yazın…"
          multiline
          editable={!working}
          onSubmitEditing={submit}
          accessibilityLabel="Mesaj yaz"
        />
        {working ? (
          <Pressable accessibilityLabel="Durdur" onPress={() => void stopAll()} style={btn(colors.err)}><Icon name="stop" color={colors.err} /></Pressable>
        ) : text.trim() ? (
          <Pressable accessibilityLabel="Gönder" onPress={submit} style={btn(colors.blue)}><Icon name="send" color={colors.cyan} /></Pressable>
        ) : (
          <Pressable accessibilityLabel={j.status === 'listening' ? 'Dinlemeyi bitir' : 'Konuş'} onPress={() => void toggleMic()} style={[btn(colors.blue), j.status === 'listening' && { backgroundColor: colors.cyan }]}>
            <Icon name="mic" color={j.status === 'listening' ? '#021021' : colors.cyan} />
          </Pressable>
        )}
      </Row>

      <Modal visible={historyOpen} animationType="slide" onRequestClose={() => setHistoryOpen(false)}>
        <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: 48 }}>
          <Row style={{ padding: 16, justifyContent: 'space-between' }}>
            <Text style={{ color: colors.text, fontFamily: fonts.semi, fontSize: 20 }}>Konuşma geçmişi</Text>
            <Button label="Kapat" kind="ghost" small onPress={() => setHistoryOpen(false)} />
          </Row>
          <FlatList
            data={j.conversations}
            keyExtractor={(c) => String(c.id)}
            ListEmptyComponent={<Empty title="Henüz konuşma yok" hint="İlk mesajınızı gönderdiğinizde burada görünür." />}
            contentContainerStyle={{ padding: 16, gap: 10 }}
            renderItem={({ item }) => (
              <Row style={{ backgroundColor: colors.panel, borderRadius: radius.md, borderWidth: 1, borderColor: item.id === j.conversationId ? colors.blue : colors.line, padding: 12 }}>
                <Pressable style={{ flex: 1 }} onPress={() => { void openConversation(item.id); setHistoryOpen(false); }}>
                  <Text numberOfLines={1} style={{ color: colors.text, fontFamily: fonts.semi, fontSize: 15 }}>{item.title}</Text>
                  <Text style={{ color: colors.dim, fontFamily: fonts.regular, fontSize: 12 }}>{fmtDate(item.updatedAt)}</Text>
                </Pressable>
                <Button label="Sil" kind="danger" small onPress={() => void deleteConversation(item.id)} />
              </Row>
            )}
          />
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const btn = (c: string) => ({ width: 46, height: 46, borderRadius: 23, borderWidth: 1.5, borderColor: c, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: colors.panelHi });
