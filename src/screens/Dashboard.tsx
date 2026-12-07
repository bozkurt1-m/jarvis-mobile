import React from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Core } from '../components/Core';
import { Icon } from '../components/Icons';
import { Waveform } from '../components/Waveform';
import { Body, Button, Card, ErrorBanner, H, Pill, ProgressBar, Row } from '../components/ui';
import { byId } from '../config/models';
import { dismissError, downloadRecommended, stopAll, stopSpeakingOnly, toggleMic, useJarvis } from '../state/jarvis';
import { fmtBytes } from '../services/format';
import { colors, fonts } from '../theme';
import type { JarvisStatus } from '../types';

const LABEL: Record<JarvisStatus, string> = {
  booting: 'Başlatılıyor', idle: 'Hazır', loading_model: 'Model yükleniyor', listening: 'Dinliyor',
  transcribing: 'Çözümlüyor', thinking: 'Düşünüyor', speaking: 'Konuşuyor', error: 'Hata',
};

export function Dashboard({ goto }: { goto: (t: 'chat' | 'models') => void }) {
  const j = useJarvis();
  const { width, height } = useWindowDimensions();
  const wide = width > height;
  const size = Math.min(wide ? height - 120 : width - 56, 300);
  const hasLlm = !!j.loaded.llm;
  const rec = j.recommended;
  const missing = (['llm', 'stt', 'tts'] as const).map((k) => (rec[k] ? byId(rec[k]!) : undefined)).filter((e) => e && j.installed[e.id] == null);
  const downloading = Object.entries(j.downloads).filter(([, d]) => ['checking', 'downloading', 'extracting', 'verifying'].includes(d.status));
  const totalBytes = missing.reduce((a, e) => a + (e?.approxBytes ?? 0), 0);

  const micAction = () => {
    if (j.status === 'speaking') void stopSpeakingOnly();
    else if (j.status === 'thinking') void stopAll();
    else void toggleMic();
  };
  const micIcon = j.status === 'thinking' || j.status === 'speaking' ? 'stop' : 'mic';
  const active = j.status === 'listening' || j.status === 'speaking';
  const statusText = j.status === 'idle' && !hasLlm ? 'Model gerekli' : LABEL[j.status];

  const status = (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <Text style={{ color: colors.text, fontFamily: fonts.light, fontSize: 30, letterSpacing: 1 }} accessibilityLiveRegion="polite">{statusText}</Text>
      <Text style={{ color: colors.dim, fontFamily: fonts.regular, fontSize: 13, textAlign: 'center' }}>
        {j.statusDetail || (hasLlm ? `${byId(j.loaded.llm!)?.name} · ${j.loaded.gpu ? 'GPU' : 'CPU'}` : 'Başlamak için bir model indirin')}
      </Text>
      {hasLlm && j.status === 'idle' ? <Pill label="Çevrimdışı kullanıma hazır" tone="ok" /> : null}
    </View>
  );

  const controls = (
    <View style={{ alignItems: 'center', gap: 16, width: '100%' }}>
      <Waveform active={active} />
      <Pressable
        onPress={micAction}
        disabled={!hasLlm || j.status === 'loading_model' || j.status === 'transcribing'}
        accessibilityRole="button"
        accessibilityLabel={j.status === 'listening' ? 'Dinlemeyi bitir' : micIcon === 'stop' ? 'Durdur' : 'Konuşmak için dokunun'}
        style={({ pressed }) => ({
          width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center',
          backgroundColor: j.status === 'listening' ? colors.cyan : colors.panelHi,
          borderWidth: 2, borderColor: colors.blue, opacity: !hasLlm ? 0.4 : pressed ? 0.8 : 1,
        })}
      >
        <Icon name={micIcon} size={34} color={j.status === 'listening' ? '#021021' : colors.cyan} />
      </Pressable>
      <Button label="Yazarak sohbet et" kind="ghost" onPress={() => goto('chat')} />
    </View>
  );

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16, flexGrow: 1 }}>
      {j.error ? <ErrorBanner text={j.error} onClose={dismissError} /> : null}
      <View style={{ flexDirection: wide ? 'row' : 'column', alignItems: 'center', justifyContent: 'center', gap: 20, flex: 1 }}>
        <View style={{ alignItems: 'center', gap: 14 }}>
          <Core status={j.status} size={size} />
          {wide ? null : status}
        </View>
        <View style={{ flex: wide ? 1 : undefined, width: wide ? undefined : '100%', alignItems: 'center', gap: 18 }}>
          {wide ? status : null}
          {controls}
        </View>
      </View>

      {!hasLlm && j.status !== 'loading_model' && missing.length > 0 ? (
        <Card>
          <H>İlk kurulum</H>
          <Body dim>
            JARVIS'in internetsiz çalışması için üç model gerekir. Bir kez indirilir; sonrasında internet gerekmez.
            İndirme yaklaşık {fmtBytes(totalBytes)} tutar, Wi‑Fi önerilir.
          </Body>
          {missing.map((e) => (
            <Row key={e!.id} style={{ justifyContent: 'space-between' }}>
              <Body>{e!.name}</Body>
              <Body dim>{fmtBytes(e!.approxBytes)}</Body>
            </Row>
          ))}
          {downloading.map(([id, d]) => (
            <View key={id} style={{ gap: 4 }}>
              <Body dim>{byId(id)?.name}: {d.message}</Body>
              <ProgressBar value={d.progress} />
            </View>
          ))}
          <Button label={downloading.length ? 'İndiriliyor…' : 'Önerilen modelleri indir'} disabled={downloading.length > 0} onPress={() => void downloadRecommended()} />
          <Button label="Model yönetimi" kind="ghost" onPress={() => goto('models')} />
        </Card>
      ) : null}
    </ScrollView>
  );
}
