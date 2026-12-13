import { memo, useEffect } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedProps, useDerivedValue, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';
import { BADGE_SPIN, badgeSpinEasing, projectBadge } from '../data/badge-rotation';
import { useTranslation } from '../i18n/context';
import { BADGE_SHAPES } from '../data/badge-shapes';
import { badgeDesignForCycle } from '../data/collection-design';
import { BADGE_VIEW_BOX, ChampionBadgeFace } from './badge-art';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedGroup = Animated.createAnimatedComponent(G);
export default memo(function ChampionBadgeViewer({ cycle, size, active, earned = true }: { cycle: number; size: number; active: boolean; earned?: boolean }) {
  const { t } = useTranslation(), reduced = useReducedMotion();
  const yaw = useSharedValue(0), pitch = useSharedValue(0), startYaw = useSharedValue(0);
  const outline = BADGE_SHAPES[badgeDesignForCycle(cycle).animal].outline;
  const frame = useDerivedValue(() => projectBadge(yaw.value, pitch.value, outline));
  const rim = useAnimatedProps(() => ({ d: frame.value.rim }));
  const front = useAnimatedProps(() => ({ opacity: frame.value.front ? 1 : 0, matrix: frame.value.matrix }));
  const reverse = useAnimatedProps(() => ({ opacity: frame.value.front ? 0 : 1, matrix: frame.value.matrix }));
  useEffect(() => {
    if (!active || reduced) return;
    yaw.value = 0;
    pitch.value = 10;
    yaw.value = withTiming(BADGE_SPIN.degrees, { duration: BADGE_SPIN.duration, easing: badgeSpinEasing, reduceMotion: ReduceMotion.System });
    return () => cancelAnimation(yaw);
  }, [active, reduced, yaw, pitch]);
  const pan = usePanGesture({
    enabled: active, runOnJS: false, maxPointers: 1, activeOffsetX: [-5, 5], failOffsetY: [-10, 10],
    onActivate: () => { 'worklet'; cancelAnimation(yaw); cancelAnimation(pitch); startYaw.value = yaw.value % 360; },
    onUpdate: e => { 'worklet'; yaw.value = startYaw.value + e.translationX * 1.3; },
  });
  return <GestureDetector gesture={pan}><View collapsable={false} accessible accessibilityRole="adjustable" accessibilityLabel={t('Rotate badge')}
    accessibilityActions={[{ name: 'increment', label: t('Rotate right') }, { name: 'decrement', label: t('Rotate left') }]}
    onAccessibilityAction={event => {
      const action = event.nativeEvent.actionName;
      if (action !== 'increment' && action !== 'decrement') return;
      cancelAnimation(yaw);
      yaw.value = withTiming(yaw.value + (action === 'increment' ? 180 : -180), { duration: 310, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.System });
    }} style={{ width: size, height: size }}>
    <Svg width={size} height={size} viewBox={BADGE_VIEW_BOX} pointerEvents="none" accessible={false}>
      <AnimatedPath animatedProps={rim} d="M0 0" fill="#424349" stroke="#25262B" strokeWidth={0.5} />
      <AnimatedGroup animatedProps={front} opacity={1}><ChampionBadgeFace cycle={cycle} earned={earned} side="front" /></AnimatedGroup>
      <AnimatedGroup animatedProps={reverse} opacity={0}><ChampionBadgeFace cycle={cycle} earned={earned} side="back" /></AnimatedGroup>
    </Svg>
  </View></GestureDetector>;
});
