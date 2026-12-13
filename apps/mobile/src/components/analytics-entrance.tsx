import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, type LayoutRectangle, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, Easing, Extrapolation, interpolate, ReduceMotion,
  type SharedValue, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useTranslation } from '../i18n/context';
import { space } from './design-tokens';
import { createThemedStyles } from './theme';

const COUNT_END = 1000;
const CAPTION_START = COUNT_END + 500;
const MOVE_START = CAPTION_START + 650;
const ENTRANCE_END = MOVE_START + 2350;
const NUMBER_SIZE = 55;
const SIGN_SIZE = 26;
const INTRO_NUMBER_SCALE = 2.15;
const INTRO_DETAIL_SCALE = 1.38;

type MetricField = 'number' | 'sign' | 'caption';
type MetricFrames = Record<MetricField, LayoutRectangle>;
type Viewport = { width: number; height: number; centerY?: number };

export function useAnalyticsEntrance(rate: number | null) {
  const reduced = useReducedMotion();
  const { height: windowHeight } = useWindowDimensions();
  const enabled = rate !== null && !reduced;
  const [finished, setFinished] = useState(!enabled);
  const [viewport, setViewport] = useState<Viewport>({ width: 0, height: 0 });
  const [windowY, setWindowY] = useState<number | null>(null);
  const [target, setTarget] = useState<LayoutRectangle | null>(null);
  const [fields, setFields] = useState<Partial<MetricFrames>>({});
  const root = useRef<ComponentRef<typeof View>>(null), metric = useRef<ComponentRef<typeof View>>(null);
  const elapsed = useSharedValue(enabled ? 0 : ENTRANCE_END);
  const showing = enabled && !finished;
  const finish = useCallback(() => setFinished(true), []);
  const measure = useCallback(() => {
    if (!showing || !root.current) return;
    metric.current?.measureLayout(root.current, (x, y, width, height) => setTarget({ x, y, width, height }));
  }, [showing]);
  function onLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setViewport(previous => previous.width === width && previous.height === height ? previous : { width, height });
    if (showing) root.current?.measureInWindow((_x, y) => setWindowY(y));
    measure();
  }
  function onFieldLayout(field: MetricField, event: LayoutChangeEvent) {
    if (!showing) return;
    const frame = event.nativeEvent.layout;
    setFields(previous => ({ ...previous, [field]: frame }));
  }
  const hasViewport = viewport.height > 0 && viewport.width > 0;
  const frames = target && fields.number && fields.sign && fields.caption ? {
    number: inViewport(target, fields.number),
    sign: inViewport(target, fields.sign),
    caption: inViewport(target, fields.caption),
  } : null;
  const measured = frames !== null;
  useEffect(() => {
    if (!showing || !hasViewport) return;
    if (!measured) {
      // If the native layout cannot supply a destination, reveal the page normally.
      const fallback = setTimeout(finish, 450);
      return () => clearTimeout(fallback);
    }
    elapsed.value = withTiming(ENTRANCE_END, { duration: ENTRANCE_END, easing: Easing.linear, reduceMotion: ReduceMotion.System }, done => {
      'worklet';
      if (done) scheduleOnRN(finish);
    });
    return () => cancelAnimation(elapsed);
  }, [showing, hasViewport, measured, elapsed, finish]);
  const underlyingStyle = useAnimatedStyle(() => ({
    opacity: showing ? interpolate(elapsed.value, [MOVE_START + 150, ENTRANCE_END], [0, 1], Extrapolation.CLAMP) : 1,
  }));
  const centerY = windowY === null ? viewport.height / 2 : windowHeight / 2 - windowY;
  return { root, metric, onLayout, onFieldLayout, measure, showing, viewport: { ...viewport, centerY }, frames, elapsed, underlyingStyle };
}

function inViewport(parent: LayoutRectangle, field: LayoutRectangle): LayoutRectangle {
  return { ...field, x: parent.x + field.x, y: parent.y + field.y };
}

function IntroNumber({ count }: { count: SharedValue<number> }) {
  const { t } = useTranslation(), styles = useAnalyticsMetricStyles();
  const [value, setValue] = useState(0);
  useAnimatedReaction(() => count.value, (current, previous) => {
    if (current !== previous) scheduleOnRN(setValue, current);
  });
  return <Text style={[styles.percent, styles.countAlign]}>{t('{value0}', { value0: value })}</Text>;
}

function settleTransform(time: number, offsetX: number, offsetY: number, scale: number) {
  'worklet';
  const t = Math.max(0, Math.min(1, (time - MOVE_START) / (ENTRANCE_END - MOVE_START)));
  // Quintic easing gives both position and scale a gentle start and stop.
  const remaining = 1 - t * t * t * (10 + t * (-15 + 6 * t));
  return [{ translateX: offsetX * remaining }, { translateY: offsetY * remaining }, { scale: 1 + (scale - 1) * remaining }];
}

function digitCount(value: number) {
  'worklet';
  return value >= 100 ? 3 : value >= 10 ? 2 : 1;
}

export function AnalyticsIntro({ elapsed, viewport, frames, rate, caption }: {
  elapsed: SharedValue<number>; viewport: Viewport; frames: MetricFrames | null; rate: number; caption: string;
}) {
  const { t } = useTranslation(), styles = useAnalyticsMetricStyles();
  const number = frames?.number, sign = frames?.sign, label = frames?.caption;
  const captionScale = label ? Math.min(INTRO_DETAIL_SCALE, viewport.width / label.width) : INTRO_DETAIL_SCALE;
  const faceHeight = number?.height ?? 0;
  const faceWidth = (number?.width ?? 0) + (sign?.width ?? 0);
  const middleX = viewport.width / 2, middleY = viewport.centerY ?? viewport.height / 2;
  const spaceAroundCount = 2 * Math.min(middleY - space.xs, viewport.height - middleY - space.xs - space.xxs - (label?.height ?? 0) * captionScale);
  const scale = frames ? Math.min(INTRO_NUMBER_SCALE, (viewport.width - 2 * space.xs) / faceWidth,
    Math.max(1, spaceAroundCount / faceHeight)) : INTRO_NUMBER_SCALE;
  const signScale = Math.min(INTRO_DETAIL_SCALE, scale);
  const signOffset = number && sign ? number.y + number.height - sign.y - sign.height : 0;
  const signCenterY = middleY + faceHeight * scale / 2 - (signOffset + (sign?.height ?? 0) / 2) * signScale;
  const labelCenterY = middleY + faceHeight * scale / 2 + space.xxs * captionScale + (label?.height ?? 0) * captionScale / 2;
  const count = useDerivedValue(() => {
    const progress = Math.min(1, elapsed.value / COUNT_END);
    return Math.floor(rate * progress * (1 + 0.2 * (1 - progress)));
  });
  const unusedWidth = useDerivedValue(() => number ? number.width * (1 - digitCount(count.value) / digitCount(rate)) * scale : 0);
  // Each glyph settles onto its own measured position using compositor transforms.
  const numberStyle = useAnimatedStyle(() => ({
    transform: settleTransform(elapsed.value,
      number && sign ? middleX - (sign.width * signScale + unusedWidth.value) / 2 - number.x - number.width / 2 : 0,
      number ? middleY - number.y - number.height / 2 : 0, scale),
  }));
  const signStyle = useAnimatedStyle(() => ({
    transform: settleTransform(elapsed.value,
      number && sign ? middleX + (number.width * scale - unusedWidth.value) / 2 - sign.x - sign.width / 2 : 0,
      sign ? signCenterY - sign.y - sign.height / 2 : 0, signScale),
  }));
  const captionStyle = useAnimatedStyle(() => ({
    opacity: interpolate(elapsed.value, [CAPTION_START, MOVE_START], [0, 1], Extrapolation.CLAMP),
    transform: settleTransform(elapsed.value, label ? middleX - label.x - label.width / 2 : 0,
      label ? labelCenterY - label.y - label.height / 2 : 0, captionScale),
  }));
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.overlay}>
    {number && sign && label ? <>
      <Animated.View style={[styles.floating, { left: number.x, top: number.y, width: number.width }, numberStyle]}>
        <IntroNumber count={count} />
      </Animated.View>
      <Animated.View style={[styles.floating, { left: sign.x, top: sign.y, width: sign.width }, signStyle]}>
        <Text style={[styles.percent, styles.sign]}>%</Text>
      </Animated.View>
      <Animated.View style={[styles.floating, { left: label.x, top: label.y, width: label.width }, captionStyle]}>
        <Text style={styles.caption}>{caption}</Text>
      </Animated.View>
    </> : <Animated.View style={numberStyle}><Text style={styles.percent}>{t('{value0}', { value0: 0 })}<Text style={[styles.sign, styles.initialSign]}>%</Text></Text></Animated.View>}
  </View>;
}

export const useAnalyticsMetricStyles = createThemedStyles(c => StyleSheet.create({
  overlay: { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' },
  floating: { position: 'absolute' },
  percent: { fontSize: NUMBER_SIZE, fontWeight: '500', color: c.text, letterSpacing: -2, fontVariant: ['tabular-nums'] },
  sign: { fontSize: SIGN_SIZE, color: c.muted, letterSpacing: -0.5 },
  initialSign: { fontSize: SIGN_SIZE * INTRO_DETAIL_SCALE / INTRO_NUMBER_SCALE },
  caption: { color: c.muted, fontSize: 13, lineHeight: 20 },
  valueLine: { flexDirection: 'row', alignItems: 'baseline', alignSelf: 'flex-start' },
  countAlign: { textAlign: 'right' },
  measure: { alignSelf: 'flex-start' },
  hidden: { opacity: 0 },
}));
