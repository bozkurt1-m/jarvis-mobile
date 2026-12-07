import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Body, Button, Card, ErrorBanner, H, Pill, ProgressBar, Row } from '../components/ui';
import { dismissError, pauseDl, removeModel, selectModel, startDownload, useJarvis } from '../state/jarvis';
import { fmtBytes } from '../services/format';
import { colors, fonts } from '../theme';
import type { Fit, ModelAssessment } from '../types';

const FIT: Record<Fit, { label: string; tone: 'ok' | 'blue' | 'warn' | 'err' }> = {
  recommended: { label: 'Önerilen', tone: 'ok' },
  ok: { label: 'Uyumlu', tone: 'blue' },
  tight: { label: 'Sınırda', tone: 'warn' },
  no: { label: 'Uygun değil', tone: 'err' },
};

function ModelCard({ a }: { a: ModelAssessment }) {
  const j = useJarvis();
  const e = a.entry;
  const installed = j.installed[e.id] != null;
  const loaded = j.loaded[e.kind] === e.id;
  const dl = j.downloads[e.id];
  const busy = dl && ['checking', 'downloading', 'extracting', 'verifying'].includes(dl.status);
  const isRec = j.recommended[e.kind] === e.id;

  return (
    <Card>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: colors.text, fontFamily: fonts.semi, fontSize: 16 }}>{e.name}</Text>
          <Text style={{ color: colors.dim, fontFamily: fonts.regular, fontSize: 13 }}>{e.paramsLabel}</Text>
        </View>
        <Pill label={FIT[a.fit].label} tone={FIT[a.fit].tone} />
      </Row>
      <Row style={{ justifyContent: 'space-between' }}>
        <Body dim>İndirme boyutu</Body><Body>{fmtBytes(installed ? j.installed[e.id]! : e.approxBytes)}</Body>
      </Row>
      <Row style={{ justifyContent: 'space-between' }}>
        <Body dim>Tahmini bellek</Body><Body>{fmtBytes(a.estimatedRamBytes)}</Body>
      </Row>
      <Body dim>{a.reason}</Body>
      {e.note ? <Body dim>{e.note}</Body> : null}
      {!e.verified && !installed ? <Body dim>Bağlantı, indirme başlamadan önce sunucuda doğrulanır.</Body> : null}
      <Body dim style={{ fontSize: 12 }}>Lisans: {e.license}</Body>

      {busy ? (
        <View style={{ gap: 6 }}>
          <ProgressBar value={dl!.progress} />
          <Body dim>{dl!.message}</Body>
          {dl!.status === 'downloading' ? <Button label="Duraklat" kind="ghost" small onPress={() => void pauseDl(e.id)} /> : null}
        </View>
      ) : installed ? (
        <Row>
          {loaded ? <Pill label="Yüklü ve kullanımda" tone="ok" /> : <Button label="Kullan" small onPress={() => void selectModel(e.id)} />}
          <Button label="Sil" kind="danger" small onPress={() => void removeModel(e.id)} />
        </Row>
      ) : (
        <View style={{ gap: 6 }}>
          {dl?.status === 'error' ? <Body style={{ color: colors.err }}>{dl.message}</Body> : null}
          {dl?.status === 'paused' ? <Body dim>Duraklatıldı. Devam ettiğinizde kaldığı yerden sürer.</Body> : null}
          <Button
            label={dl?.status === 'paused' ? 'İndirmeye devam et' : a.fit === 'no' ? 'Yine de indir' : isRec ? 'İndir (önerilen)' : 'İndir'}
            kind={a.fit === 'no' ? 'ghost' : 'primary'}
            small
            onPress={() => void startDownload(e.id)}
          />
        </View>
      )}
    </Card>
  );
}

export function Models() {
  const j = useJarvis();
  const section = (title: string, hint: string, list: ModelAssessment[]) => (
    <View style={{ gap: 10 }}>
      <H>{title}</H>
      <Body dim>{hint}</Body>
      {list.map((a) => <ModelCard key={a.entry.id} a={a} />)}
    </View>
  );
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 22 }}>
      {j.error ? <ErrorBanner text={j.error} onClose={dismissError} /> : null}
      {!j.hardware ? <Body dim>Donanım analiz ediliyor…</Body> : null}
      {section('Sohbet modeli', 'Cihazınızın belleğine göre önerilir. Uygun değilse daha küçük model seçin.', j.assessments.llm)}
      {section('Ses tanıma', 'Çok dilli Whisper — Türkçeyi anlar. Mikrofon için gereklidir.', j.assessments.stt)}
      {section('Seslendirme', 'Türkçe Piper sesi. JARVIS yanıtlarını cihaz üzerinde okur.', j.assessments.tts)}
    </ScrollView>
  );
}
