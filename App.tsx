import React, { useEffect, useState } from 'react';
import { Pressable, StatusBar, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts, Sora_300Light, Sora_400Regular, Sora_600SemiBold, Sora_700Bold } from '@expo-google-fonts/sora';
import { Icon, type IconName } from './src/components/Icons';
import { Chat } from './src/screens/Chat';
import { Dashboard } from './src/screens/Dashboard';
import { Memory } from './src/screens/Memory';
import { Models } from './src/screens/Models';
import { Notes } from './src/screens/Notes';
import { Settings } from './src/screens/Settings';
import { System } from './src/screens/System';
import { boot } from './src/state/jarvis';
import { colors, fonts } from './src/theme';

type Tab = 'panel' | 'chat' | 'models' | 'system' | 'notes' | 'memory' | 'settings';
const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: 'panel', label: 'Panel', icon: 'panel' },
  { key: 'chat', label: 'Sohbet', icon: 'chat' },
  { key: 'models', label: 'Modeller', icon: 'models' },
  { key: 'system', label: 'Sistem', icon: 'system' },
  { key: 'notes', label: 'Notlar', icon: 'notes' },
  { key: 'memory', label: 'Hafıza', icon: 'memory' },
  { key: 'settings', label: 'Ayarlar', icon: 'settings' },
];

function Shell() {
  const [tab, setTab] = useState<Tab>('panel');
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width > height;

  useEffect(() => { void boot(); }, []);

  const nav = (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: wide ? 'column' : 'row', justifyContent: 'space-around', backgroundColor: colors.navy, borderColor: colors.line,
        ...(wide ? { borderRightWidth: 1, paddingTop: insets.top + 8, paddingLeft: insets.left, width: 76 + insets.left } : { borderTopWidth: 1, paddingBottom: Math.max(insets.bottom, 6), paddingTop: 6 }),
      }}
    >
      {TABS.map((t) => {
        const on = tab === t.key;
        return (
          <Pressable key={t.key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t.label} onPress={() => setTab(t.key)}
            style={{ alignItems: 'center', gap: 3, paddingVertical: 4, paddingHorizontal: 2, flex: wide ? undefined : 1 }}>
            <Icon name={t.icon} size={22} color={on ? colors.cyan : colors.dim} />
            <Text numberOfLines={1} style={{ color: on ? colors.cyan : colors.dim, fontFamily: on ? fonts.semi : fonts.regular, fontSize: 10.5 }}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );

  const screen = {
    panel: <Dashboard goto={(t) => setTab(t)} />,
    chat: <Chat />,
    models: <Models />,
    system: <System />,
    notes: <Notes />,
    memory: <Memory />,
    settings: <Settings />,
  }[tab];

  return (
    <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', backgroundColor: colors.bg }}>
      {wide ? nav : null}
      <View style={{ flex: 1, paddingTop: wide ? insets.top : insets.top, paddingRight: wide ? insets.right : 0, backgroundColor: colors.bg }}>{screen}</View>
      {wide ? null : nav}
    </View>
  );
}

export default function App() {
  const [loaded] = useFonts({ Sora_300Light, Sora_400Regular, Sora_600SemiBold, Sora_700Bold });
  if (!loaded) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <Shell />
    </SafeAreaProvider>
  );
}
