import { type ReactNode, type RefObject, useEffect, useRef } from 'react';
import { type AccessibilityProps, type LayoutRectangle, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { LinearTransition, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { feedback } from '../utils/feedback';

type Props = AccessibilityProps & Pick<ViewProps, 'onAccessibilityAction'> & {
  id: string; enabled: boolean; positions: RefObject<Record<string, LayoutRectangle>>;
  onDrop?: (id: string, target: string) => void; style?: StyleProp<ViewStyle>; children: ReactNode;
  axis?: 'both' | 'vertical'; onDragStateChange?: (dragging: boolean) => void;
};
const rowTransition = LinearTransition.duration(160).reduceMotion(ReduceMotion.System);
export default function DraggableHabit({ id, enabled, positions, onDrop, style, children, axis = 'both', onDragStateChange, ...accessibility }: Props) {
  const x = useSharedValue(0), y = useSharedValue(0), active = useSharedValue(false);
  const latest = useRef({ id, enabled, positions, onDrop, onDragStateChange });
  latest.current = { id, enabled, positions, onDrop, onDragStateChange };
  const mounted = useRef(true);
  const dragging = useRef(false);
  function notifyDragging(value: boolean) {
    if (dragging.current === value) return;
    dragging.current = value;
    latest.current.onDragStateChange?.(value);
  }
  function start() { if (mounted.current && latest.current.enabled) { notifyDragging(true); feedback('longPress'); } }
  const measured = useRef<LayoutRectangle | null>(null);
  useEffect(() => {
    mounted.current = true;
    if (measured.current) positions.current[id] = measured.current;
    return () => { mounted.current = false; delete positions.current[id]; notifyDragging(false); };
  }, [id, positions]);
  function finish(dx: number, dy: number) {
    const { id, positions, onDrop } = latest.current;
    const origin = positions.current[id];
    if (!origin) return;
    const point = { x: origin.x + origin.width / 2 + dx, y: origin.y + origin.height / 2 + dy };
    let closest = id, distance = Infinity;
    for (const [target, rect] of Object.entries(positions.current)) {
      const next = Math.hypot(rect.x + rect.width / 2 - point.x, rect.y + rect.height / 2 - point.y);
      if (next < distance) { closest = target; distance = next; }
    }
    if (closest !== id) {
      // The parent applies the new layout. Clear the old drag offset first.
      x.value = 0;
      y.value = 0;
      onDrop?.(id, closest);
      feedback('selection');
    }
  }
  function end(dx: number, dy: number, canceled: boolean) {
    try { if (!canceled && mounted.current && latest.current.enabled) finish(dx, dy); } finally { notifyDragging(false); }
  }
  const gesture = usePanGesture({
    enabled, runOnJS: false, maxPointers: 1, activateAfterLongPress: 350, cancelsJSResponder: true,
    onActivate: () => { 'worklet'; active.value = true; scheduleOnRN(start); },
    onUpdate: (event) => { 'worklet'; x.value = axis === 'vertical' ? 0 : event.translationX; y.value = event.translationY; },
    onDeactivate: (event) => {
      'worklet';
      active.value = false;
      scheduleOnRN(end, axis === 'vertical' ? 0 : event.translationX, event.translationY, event.canceled);
      x.value = withTiming(0, { duration: 160, reduceMotion: ReduceMotion.System });
      y.value = withTiming(0, { duration: 160, reduceMotion: ReduceMotion.System });
    },
  });
  const animated = useAnimatedStyle(() => ({ zIndex: active.value ? 5 : 0, opacity: active.value ? 0.85 : 1, transform: [{ translateX: x.value }, { translateY: y.value }] }));
  return <GestureDetector gesture={gesture}><Animated.View {...accessibility} layout={axis === 'vertical' ? rowTransition : undefined}
    onLayout={(event) => { measured.current = event.nativeEvent.layout; positions.current[id] = event.nativeEvent.layout; }}
    style={[style, animated]}>
    {children}
  </Animated.View></GestureDetector>;
}
