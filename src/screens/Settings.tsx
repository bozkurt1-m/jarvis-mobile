import React from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import { Body, Button, Card, H, Row } from '../components/ui';
import { updateSettings, useJarvis } from '../state/jarvis';
import { colors, fonts } from '../theme';

function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.text, fontFamily: fonts.semi, fontSize: 15 }}>{label}</Text>
        {hint ? <Body dim style={{ fontSize: 12 }}>{hint}</Body> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ false: colors.line, true: colors.blue }} thumbColor={value ? colors.cyan : colors.dim} accessibilityLabel={label} />
    </Row>
  );
}

export function Settings() {
  const j = useJarvis();
  const s = j.settings;
  const rate = (d: number) => updateSettings({ speechRate: Math.min(1.4, Math.max(0.7, Math.round((s.speechRate + d) * 10) / 10)) });
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
      <Card>
        <H>Ses</H>
        <Toggle label="Yanıtları sesli oku" hint="Yanıtlar cihazda Türkçe seslendirilir." value={s.autoSpeak} onChange={(v) => void updateSettings({ autoSpeak: v })} />
        <Toggle label="Sessizlikte kaydı bitir" hint="Konuşmanız bitince mikrofon kendiliğinden kapanır." value={s.autoStopOnSilence} onChange={(v) => void updateSettings({ autoStopOnSilence: v })} />
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={{ color: colors.text, fontFamily: fonts.semi, fontSize: 15 }}>Konuşma hızı</Text>
          <Row>
            <Button label="−" kind="ghost" small onPress={() => void rate(-0.1)} />
            <Text style={{ color: colors.cyan, fontFamily: fonts.semi, fontSize: 15, minWidth: 40, textAlign: 'center' }}>{s.speechRate.toFixed(1).replace('.', ',')}×</Text>
            <Button label="+" kind="ghost" small onPress={() => void rate(0.1)} />
          </Row>
        </Row>
      </Card>

      <Card>
        <H>Yapay zekâ</H>
        <Toggle label="GPU hızlandırma" hint="Destekleyen cihazlarda daha hızlıdır. Model yüklenirken sorun çıkarsa otomatik kapanır. Değişiklik, model yeniden yüklenince geçerli olur." value={s.useGpu} onChange={(v) => void updateSettings({ useGpu: v })} />
        <Text style={{ color: colors.text, fontFamily: fonts.semi, fontSize: 15 }}>Bağlam uzunluğu</Text>
        <Row>
          {[1024, 2048, 4096].map((n) => (
            <Button key={n} label={String(n)} kind={s.contextSize === n ? 'primary' : 'ghost'} small onPress={() => void updateSettings({ contextSize: n })} />
          ))}
        </Row>
        <Body dim style={{ fontSize: 12 }}>Uzun bağlam daha çok bellek kullanır. Düşük bellekli telefonlarda 1024 veya 2048 önerilir. Değişiklik, model yeniden yüklenince geçerli olur.</Body>
        <Toggle label="Arka planda belleği boşalt" hint="Uygulama arka planda 90 saniye kalırsa modeller kapatılır; pil ve bellek korunur." value={s.unloadInBackground} onChange={(v) => void updateSettings({ unloadInBackground: v })} />
      </Card>

      <Card>
        <H>Gizlilik</H>
        <Body dim>Sohbetler, notlar ve hafıza yalnızca bu telefonda saklanır. Yapay zekâ, ses tanıma ve seslendirme tamamen cihaz üzerinde çalışır. İnternet yalnızca model indirirken kullanılır.</Body>
      </Card>
      <Body dim style={{ textAlign: 'center', fontSize: 12 }}>JARVIS Mobile 0.1.0</Body>
    </ScrollView>
  );
}
