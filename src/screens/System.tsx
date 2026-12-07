import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import * as Battery from 'expo-battery';
import { Body, Button, Card, H, Row } from '../components/ui';
import { byId } from '../config/models';
import { unloadAll, useJarvis } from '../state/jarvis';
import { fmtBytes } from '../services/format';

function Line({ k, v }: { k: string; v: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <Body dim style={{ flex: 1 }}>{k}</Body>
      <Body style={{ flex: 1.4, textAlign: 'right' }}>{v}</Body>
    </Row>
  );
}

export function System() {
  const j = useJarvis();
  const hw = j.hardware;
  const [battery, setBattery] = useState('—');
  useEffect(() => {
    void (async () => {
      try {
        const [lvl, st] = await Promise.all([Battery.getBatteryLevelAsync(), Battery.getBatteryStateAsync()]);
        setBattery(lvl < 0 ? 'Okunamadı' : `%${Math.round(lvl * 100)}${st === Battery.BatteryState.CHARGING ? ' (şarj oluyor)' : ''}`);
      } catch {
        setBattery('Okunamadı');
      }
    })();
  }, [j.status]);

  if (!hw) return <View style={{ padding: 16 }}><Body dim>Donanım analiz ediliyor…</Body></View>;
  const loadedNames = (['llm', 'stt', 'tts'] as const).map((k) => (j.loaded[k] ? byId(j.loaded[k]!)?.name : null)).filter(Boolean);
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
      <Card>
        <H>Cihaz</H>
        <Line k="Model" v={hw.deviceName + (hw.isEmulator ? ' (emülatör)' : '')} />
        <Line k="İşletim sistemi" v={`${hw.os} ${hw.osVersion}`} />
        <Line k="İşlemci mimarisi" v={hw.cpuArch.length ? hw.cpuArch.join(', ') : 'Bilinmiyor'} />
        <Line k="Pil" v={battery} />
      </Card>
      <Card>
        <H>Bellek ve depolama</H>
        <Line k="Toplam RAM" v={fmtBytes(hw.totalRamBytes)} />
        <Line k="Tahmini kullanılabilir RAM" v={fmtBytes(hw.usableRamBytes)} />
        <Line k="Depolama" v={fmtBytes(hw.totalDiskBytes)} />
        <Line k="Boş alan" v={fmtBytes(hw.freeDiskBytes)} />
        <Body dim>Telefonlar anlık boş RAM değerini uygulamalara vermez; bu yüzden toplam RAM'den işletim sistemi payı düşülerek tahmin yapılır. Kesin sonuç, modelin cihazda yüklenmesiyle belli olur.</Body>
      </Card>
      <Card>
        <H>Hızlandırma</H>
        <Line k="Desteklenen yöntemler" v={hw.accelerators.join(', ')} />
        <Line k="Şu an kullanılan" v={j.loaded.llm ? (j.loaded.gpu ? 'GPU' : 'CPU') : '—'} />
        {j.tokensPerSecond > 0 ? <Line k="Son yanıt hızı" v={`${j.tokensPerSecond.toFixed(1)} jeton/sn`} /> : null}
      </Card>
      <Card>
        <H>Yüklü modeller</H>
        <Body dim>{loadedNames.length ? loadedNames.join(' · ') : 'Şu an belleğe yüklü model yok.'}</Body>
        <Button label="Belleği boşalt" kind="ghost" disabled={!loadedNames.length} onPress={() => void unloadAll()} />
      </Card>
    </ScrollView>
  );
}
