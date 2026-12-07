import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { levelValue } from '../state/jarvis';
import { colors } from '../theme';

const N = 31;

function Bar({ i, t, active, height }: { i: number; t: SharedValue<number>; active: boolean; height: number }) {
  const style = useAnimatedStyle(() => {
    const wave = 0.5 + 0.5 * Math.sin((t.value + i / N) * Math.PI * 2);
    const edge = 1 - Math.abs(i - (N - 1) / 2) / ((N - 1) / 2) * 0.65; // ortası yüksek
    const h = 4 + (active ? (0.15 + levelValue.value * 0.85) * wave * edge * (height - 4) : 0);
    return { height: Math.max(3, h), opacity: active ? 0.55 + levelValue.value * 0.45 : 0.3 };
  });
  return <Animated.View style={[{ width: 3, borderRadius: 2, backgroundColor: colors.cyan }, style]} />;
}

/** Ses seviyesine tepki veren dinamik dalga çubukları. */
export function Waveform({ active, height = 56 }: { active: boolean; height?: number }) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    t.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.linear }), -1);
  }, [reduced, t]);
  return (
    <View style={{ height, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: N }, (_, i) => <Bar key={i} i={i} t={t} active={active} height={height} />)}
    </View>
  );
}
