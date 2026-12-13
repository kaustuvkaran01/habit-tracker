import { memo, useEffect, useId, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, type NativeGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, ReduceMotion, type SharedValue, useAnimatedProps, useDerivedValue, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, type PathProps, RadialGradient, Stop } from 'react-native-svg';
import { useTranslation } from '../i18n/context';
import { prepareScene, projectGlow, projectScene, sceneGlowStrength, SCENE_GLOW_PEAK, type GlowSource, type ScenePath, STREAK_SCENES, SCENE_PITCH, SCENE_SIZE, SCENE_YAW, type StreakScene } from '../data/streak-scenes';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const EMPTY_PATH = 'M0 0';
const pulseTiming = { duration: 4000, easing: Easing.linear, reduceMotion: ReduceMotion.System };
const rotationTiming = { duration: 140, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System };

const FacePath = memo(function FacePath({ index, frame, colors, initial, tint, glow, strength }: {
  index: number; frame: SharedValue<ScenePath[]>; colors: string[]; initial?: ScenePath; tint: string; glow: number; strength: SharedValue<number>;
}) {
  const animatedProps = useAnimatedProps<PathProps>(() => {
    const path = frame.value[index];
    if (!path) return { d: EMPTY_PATH, strokeOpacity: 0 };
    const rim = path.emissive ? glow * strength.value : 0;
    return { d: path.d, fill: colors[path.color], strokeOpacity: Math.min(1, rim * 0.76), strokeWidth: 1 + rim * 3 };
  });
  // Paint the lit rim with its face, so foreground geometry still covers it.
  return <AnimatedPath d={initial?.d ?? EMPTY_PATH} fill={colors[initial?.color ?? 0]} stroke={glow > 0 ? tint : 'none'}
    strokeWidth={1 + glow * 3} strokeLinejoin="round" strokeOpacity={initial?.emissive ? glow * 0.76 : 0} animatedProps={animatedProps} />;
});

// Small SVG gradients follow the emissive parts without a blur/filter pass.
function Glow({ source, gradient, yaw, pitch, strength, headroom }: {
  source: GlowSource; gradient: string; yaw: SharedValue<number>; pitch: SharedValue<number>;
  strength: SharedValue<number>; headroom: number;
}) {
  const { center, radius } = source;
  const animatedProps = useAnimatedProps(() => {
    const position = projectGlow(center, yaw.value, pitch.value);
    // Once the halo reaches full opacity, the light can still spread outward.
    const overflow = Math.max(0, strength.value - headroom);
    return { ...position, r: radius * (1 + overflow * 0.4), opacity: Math.min(1, strength.value / headroom) };
  });
  const initial = projectGlow(center, SCENE_YAW, SCENE_PITCH);
  return <AnimatedCircle {...initial} opacity={1 / headroom} r={radius} fill={gradient} animatedProps={animatedProps} />;
}

export default memo(function StreakSceneViewer({ scene, stage, glow, dark, blocks }: {
  scene: StreakScene; stage: number; glow: number; dark: boolean; blocks?: NativeGesture;
}) {
  const { t } = useTranslation();
  const geometry = useMemo(() => prepareScene(scene, stage, dark, glow), [scene, stage, dark, glow]);
  const glowId = 'scene-glow-' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const palette = STREAK_SCENES[scene];
  const tint = dark ? palette.color : palette.lightColor;
  const rim = `rgb(${(dark ? palette.pigments[1] : palette.lightPigments[1]).join(',')})`;
  const initial = useMemo(() => projectScene(geometry, SCENE_YAW, SCENE_PITCH), [geometry]);
  const yaw = useSharedValue(SCENE_YAW), pitch = useSharedValue(SCENE_PITCH);
  const phase = useSharedValue(0);
  const strength = useDerivedValue(() => sceneGlowStrength(phase.value));
  const reducedMotion = useReducedMotion();
  const hasGlow = geometry.glowSources.length > 0;
  const centerOpacity = glow * (dark ? 0.76 : 0.72);
  const headroom = hasGlow ? Math.min(SCENE_GLOW_PEAK, 1 / centerOpacity) : 1;
  useEffect(() => {
    if (!hasGlow || reducedMotion) return;
    phase.value = withRepeat(withTiming(1, pulseTiming), -1, false, undefined, ReduceMotion.System);
    return () => { cancelAnimation(phase); phase.value = 0; };
  }, [hasGlow, reducedMotion, phase]);
  const startYaw = useSharedValue(SCENE_YAW), startPitch = useSharedValue(SCENE_PITCH);
  const frame = useDerivedValue(() => projectScene(geometry, yaw.value, pitch.value));
  const gesture = usePanGesture({
    runOnJS: false, minDistance: 5, maxPointers: 1, block: blocks, cancelsJSResponder: true,
    onActivate: () => {
      'worklet';
      cancelAnimation(yaw);
      startYaw.value = yaw.value % 360;
      startPitch.value = pitch.value;
    },
    onUpdate: event => {
      'worklet';
      yaw.value = startYaw.value + event.translationX * 0.8;
      pitch.value = Math.max(8, Math.min(76, startPitch.value + event.translationY * 0.35));
    },
    onDeactivate: event => {
      'worklet';
      if (event.canceled || Math.abs(event.velocityX) < 120) return;
      const coast = Math.max(-18, Math.min(18, event.velocityX * 0.025));
      yaw.value = withTiming(yaw.value + coast, rotationTiming);
    },
  });
  return <GestureDetector gesture={gesture}>
    <View collapsable={false} accessible accessibilityRole="adjustable" accessibilityLabel={t('Rotate scene')}
      accessibilityActions={[{ name: 'increment', label: t('Rotate right') }, { name: 'decrement', label: t('Rotate left') }]}
      onAccessibilityAction={event => {
        const action = event.nativeEvent.actionName;
        if (action === 'increment' || action === 'decrement') {
          yaw.value = withTiming(yaw.value + (action === 'increment' ? 45 : -45), rotationTiming);
        }
      }} style={styles.viewer}>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${SCENE_SIZE} ${SCENE_SIZE}`}>
          {hasGlow && <>
            <Defs><RadialGradient id={glowId}><Stop offset="0" stopColor={tint} stopOpacity={centerOpacity * headroom} />
              <Stop offset="0.55" stopColor={tint} stopOpacity={glow * (dark ? 0.38 : 0.36) * headroom} />
              <Stop offset="1" stopColor={tint} stopOpacity={0} /></RadialGradient></Defs>
            {geometry.glowSources.map((source, index) => <Glow key={index} source={source} gradient={`url(#${glowId})`} yaw={yaw} pitch={pitch} strength={strength} headroom={headroom} />)}
          </>}
          {Array.from({ length: geometry.pathLimit }, (_, index) =>
            <FacePath key={index} index={index} frame={frame} colors={geometry.colors} initial={initial[index]} tint={rim} glow={glow} strength={strength} />)}
        </Svg>
      </View>
    </View>
  </GestureDetector>;
});

const styles = StyleSheet.create({ viewer: { width: '100%', height: '100%', maxWidth: 392, maxHeight: 392, alignSelf: 'center' } });
