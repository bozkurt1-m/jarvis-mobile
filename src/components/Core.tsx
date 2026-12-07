import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing, useAnimatedProps, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withRepeat, withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, RadialGradient, Stop } from 'react-native-svg';
import { levelValue } from '../state/jarvis';
import { colors } from '../theme';
import type { JarvisStatus } from '../types';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const SPIN: Record<JarvisStatus, number> = {
  booting: 6000, idle: 26000, loading_model: 4000, listening: 10000, transcribing: 3500, thinking: 3000, speaking: 8000, error: 40000,
};
const TINT: Record<JarvisStatus, string> = {
  booting: colors.blue, idle: colors.blue, loading_model: colors.cyan, listening: colors.cyan, transcribing: colors.cyan,
  thinking: colors.cyan, speaking: colors.blue, error: colors.err,
};

/**
 * JARVIS çekirdeği: iki halka (biri saat yönünde, biri tersine), merkezde ses seviyesine
 * tepki veren enerji küresi. Dönüş hızı durumu anlatır; "hareketi azalt" ayarına uyar.
 */
export function Core({ status, size = 280 }: { status: JarvisStatus; size?: number }) {
  const reduced = useReducedMotion();
  const spin = useSharedValue(0);
  const pulse = useSharedValue(0);
  const tint = TINT[status];

  useEffect(() => {
    if (reduced) return;
    spin.value = 0;
    spin.value = withRepeat(withTiming(360, { duration: SPIN[status], easing: Easing.linear }), -1);
  }, [status, reduced, spin]);
  useEffect(() => {
    if (reduced) return;
    pulse.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [reduced, pulse]);

  const smooth = useDerivedValue(() => withTiming(levelValue.value, { duration: 90 }));
  const c = size / 2;

  const outer = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));
  const inner = useAnimatedStyle(() => ({ transform: [{ rotate: `${-spin.value * 1.6}deg` }] }));
  const coreProps = useAnimatedProps(() => ({ r: size * 0.15 + smooth.value * size * 0.075 + pulse.value * size * 0.008 }));
  const haloProps = useAnimatedProps(() => ({ r: size * 0.24 + smooth.value * size * 0.12, opacity: 0.18 + smooth.value * 0.3 }));

  const ticks = Array.from({ length: 48 }, (_, i) => i);

  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityLabel="JARVIS yapay zekâ çekirdeği"
      accessibilityValue={{ text: status }}
    >
      <Animated.View style={[{ position: 'absolute', width: size, height: size }, outer]}>
        <Svg width={size} height={size}>
          <Circle cx={c} cy={c} r={size * 0.47} stroke={tint} strokeOpacity={0.55} strokeWidth={1.5} strokeDasharray={`${size * 0.18} ${size * 0.05}`} fill="none" />
          <Circle cx={c} cy={c} r={size * 0.44} stroke={colors.line} strokeWidth={1} fill="none" />
        </Svg>
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', width: size, height: size }, inner]}>
        <Svg width={size} height={size}>
          <G origin={`${c}, ${c}`}>
            {ticks.map((i) => {
              const a = (i / ticks.length) * Math.PI * 2;
              const long = i % 6 === 0;
              const r1 = size * 0.36;
              const r2 = size * (long ? 0.405 : 0.385);
              return (
                <Line key={i} x1={c + Math.cos(a) * r1} y1={c + Math.sin(a) * r1} x2={c + Math.cos(a) * r2} y2={c + Math.sin(a) * r2}
                  stroke={tint} strokeOpacity={long ? 0.9 : 0.4} strokeWidth={long ? 2 : 1} />
              );
            })}
          </G>
        </Svg>
      </Animated.View>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Defs>
          <RadialGradient id="core" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.95" />
            <Stop offset="0.35" stopColor={tint} stopOpacity="0.95" />
            <Stop offset="1" stopColor={tint} stopOpacity="0.05" />
          </RadialGradient>
        </Defs>
        <AnimatedCircle cx={c} cy={c} fill={tint} animatedProps={haloProps} />
        <AnimatedCircle cx={c} cy={c} fill="url(#core)" animatedProps={coreProps} />
        <Circle cx={c} cy={c} r={size * 0.3} stroke={tint} strokeOpacity={0.35} strokeWidth={1} fill="none" />
      </Svg>
    </View>
  );
}
