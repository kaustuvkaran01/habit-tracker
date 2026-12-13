import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture, type NativeGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, Extrapolation, interpolate, ReduceMotion, type SharedValue,
  useAnimatedReaction, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { chartIndexAt, chartLayout, plotSegments, plotTrace, targetPath, traceYAt, type ChartPoint } from '../data/analytics-chart';
import { dateFromKey } from '../data/habit-calendar';
import { useTheme } from './theme';
import { useTranslation } from '../i18n/context';

export default function AnalyticsLineChart({ points, selected, onSelect, smooth, color, numeric, valueLabel, pager,
  ready = true, viewportHeight, scrollY, sectionTop }: {
  points: ChartPoint[]; selected: number; onSelect: (index: number) => void; smooth: boolean; color: string; numeric: boolean; valueLabel: string;
  pager?: NativeGesture; ready?: boolean; viewportHeight?: number; scrollY?: SharedValue<number>; sectionTop?: SharedValue<number>;
}) {
  const { colors } = useTheme(), { locale, t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const plotTop = useSharedValue(0);
  const reduced = useReducedMotion(), phase = useSharedValue(reduced ? 1 : 0);
  const started = useSharedValue(reduced);
  const start = useRef<{ x: number; y: number } | null>(null);
  const id = 'analytics-' + useId().replace(/[^a-z0-9_-]/gi, '');
  const layout = chartLayout(width, fontScale);
  const peak = Math.max(0, ...points.flatMap(point => [point.value ?? 0, point.target ?? 0]));
  const paddedPeak = peak * 1.12;
  const maximum = numeric ? peak > 0 ? Number.isFinite(paddedPeak) ? paddedPeak : peak : 1 : 100;
  const x = (index: number) => layout.left + (points.length > 1 ? index / (points.length - 1) : 0.5) * layout.plotWidth;
  const y = (value: number) => layout.height - layout.bottom - value / maximum * (layout.height - layout.bottom - layout.top);
  const geometry = useMemo(() => {
    const segments = plotSegments(points.map((point, i) => point.value === null ? null : { x: x(i), y: y(point.value) }));
    const traces = segments.map(segment => plotTrace(segment, smooth));
    return {
      segments,
      lines: traces.map(trace => trace.path),
      spans: traces.flatMap(trace => trace.spans),
      targets: plotSegments(points.map((point, i) => point.target === null ? null : { x: x(i), y: y(point.target) })).map(targetPath),
    };
  // Coordinates depend only on these inputs, not the inspected day.
  }, [points, width, fontScale, numeric, smooth]);
  const firstX = geometry.segments[0]?.[0].x ?? layout.left;
  const lastX = geometry.segments.at(-1)?.at(-1)?.x ?? firstX;
  const spans = geometry.spans;
  useAnimatedReaction(() => ready && width > 0 && (!scrollY || !sectionTop || (viewportHeight ?? 0) + scrollY.value >= sectionTop.value + plotTop.value + 72),
    visible => {
      if (!visible || started.value) return;
      started.value = true;
      phase.value = withTiming(1, { duration: 840, easing: Easing.linear, reduceMotion: ReduceMotion.System });
    });
  useEffect(() => () => cancelAnimation(phase), [phase]);
  const traceX = useDerivedValue(() => interpolate(phase.value, [0.18, 0.85], [firstX, lastX], Extrapolation.CLAMP));
  const backing = useAnimatedStyle(() => ({ opacity: interpolate(phase.value, [0, 0.18], [0, 1], Extrapolation.CLAMP) }));
  const reveal = useAnimatedStyle(() => ({
    opacity: phase.value >= 0.18 ? 1 : 0,
    width: phase.value >= 0.85 ? width : traceX.value + 1,
  }));
  const labels = useAnimatedStyle(() => ({ opacity: interpolate(phase.value, [0.53, 0.96], [0, 1], Extrapolation.CLAMP) }));
  const cursor = useAnimatedStyle(() => ({ opacity: interpolate(phase.value, [0.85, 0.96], [0, 1], Extrapolation.CLAMP) }));
  const head = useAnimatedStyle(() => {
    const value = traceYAt(spans, traceX.value);
    return {
      opacity: value !== null && phase.value >= 0.18 ? interpolate(phase.value, [0.85, 0.96], [1, 0], Extrapolation.CLAMP) : 0,
      transform: [{ translateX: traceX.value - 5 }, { translateY: (value ?? 0) - 5 }],
    };
  });
  function select(index: number) {
    if (index < 0) return;
    started.value = true;
    phase.value = 1;
    onSelect(index);
  }
  function pick(x: number) { select(chartIndexAt(x, width, fontScale, points.length)); }
  const pan = usePanGesture({
    activeOffsetX: [-6, 6], failOffsetY: [-6, 6], maxPointers: 1, runOnJS: true, block: pager,
    onActivate: event => { start.current = null; pick(event.x); },
    onUpdate: event => pick(event.x),
  });
  function axis(value: number) {
    try { return new Intl.NumberFormat(locale, { maximumSignificantDigits: 3, notation: value >= 10000 ? 'compact' : value > 0 && value < 0.01 ? 'scientific' : 'standard' }).format(value); }
    catch { return value >= 10000 || (value > 0 && value < 0.01) ? value.toExponential(1) : t('{value0}', { value0: Number(value.toPrecision(3)) }); }
  }
  const ticks = points.length ? layout.plotWidth < 125 * Math.max(1, fontScale) ? [Math.floor((points.length - 1) / 2)] : layout.plotWidth < 240 * Math.max(1, fontScale) ? [0, points.length - 1] : [0, Math.floor((points.length - 1) / 2), points.length - 1] : [];
  const chosen = points[selected];
  const guides = [0, maximum / 2, maximum];
  return <GestureDetector gesture={pan}><View collapsable={false} accessible accessibilityRole="adjustable" accessibilityLabel={t('Daily progress')} accessibilityValue={{ text: valueLabel }}
    accessibilityActions={[{ name: 'increment', label: t('Inspect next day') }, { name: 'decrement', label: t('Inspect previous day') }]}
    onAccessibilityAction={event => { const direction = event.nativeEvent.actionName === 'increment' ? 1 : event.nativeEvent.actionName === 'decrement' ? -1 : 0; if (direction && points.length) select(Math.max(0, Math.min(points.length - 1, selected + direction))); }}
    onLayout={event => { plotTop.value = event.nativeEvent.layout.y; setWidth(event.nativeEvent.layout.width); }}
    onTouchStart={event => { start.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY }; }}
    onTouchEnd={event => { const initial = start.current; start.current = null; if (initial && Math.abs(event.nativeEvent.pageX - initial.x) < 6 && Math.abs(event.nativeEvent.pageY - initial.y) < 6) pick(event.nativeEvent.locationX); }}
    onTouchCancel={() => { start.current = null; }} style={{ height: layout.height, width: '100%' }}>
    {width > 0 && <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, backing]}>
        <Svg width={width} height={layout.height}>
          {guides.map(value => <Line key={value} x1={layout.left} x2={width - layout.right} y1={y(value)} y2={y(value)} stroke={colors.border} strokeWidth={StyleSheet.hairlineWidth} />)}
          {geometry.targets.map((path, i) => <Path key={i} d={path} fill="none" stroke={colors.muted} strokeWidth={1} strokeDasharray="4 5" />)}
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.sweep, reveal]}>
        <View style={{ position: 'absolute', left: 0, top: 0, width, height: layout.height }}>
          <Svg width={width} height={layout.height}>
            <Defs><LinearGradient id={id} x1="0" x2="0" y1="0" y2="1"><Stop offset="0" stopColor={color} stopOpacity={0.24} /><Stop offset="1" stopColor={color} stopOpacity={0.02} /></LinearGradient></Defs>
            {geometry.segments.map((segment, i) => segment.length === 1
              ? <Circle key={i} cx={segment[0].x} cy={segment[0].y} r={3} fill={color} />
              : <Path key={i} d={`${geometry.lines[i]} L ${segment[segment.length - 1].x} ${y(0)} L ${segment[0].x} ${y(0)} Z`} fill={`url(#${id})`} />)}
            {geometry.lines.map((path, i) => <Path key={i} d={path} fill="none" stroke={color} strokeWidth={2.7} strokeLinecap="round" strokeLinejoin="round" />)}
          </Svg>
        </View>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, cursor]}><Svg width={width} height={layout.height}>
        {chosen && <Line x1={x(selected)} x2={x(selected)} y1={layout.top} y2={y(0)} stroke={colors.muted} strokeWidth={StyleSheet.hairlineWidth} />}
        {chosen && chosen.value !== null && <><Circle cx={x(selected)} cy={y(chosen.value)} r={6} fill={colors.panel} stroke={color} strokeWidth={2.5} /><Circle cx={x(selected)} cy={y(chosen.value)} r={2} fill={color} /></>}
      </Svg></Animated.View>
      {!!spans.length && <Animated.View style={[styles.head, { backgroundColor: color, borderColor: colors.panel }, head]} />}
      <Animated.View style={[StyleSheet.absoluteFill, labels]}><Svg width={width} height={layout.height}>
        {guides.map(value => <SvgText key={value} x={layout.left - 8} y={y(value) + layout.labelSize * 0.33} fontSize={layout.labelSize} fill={colors.muted} textAnchor="end">{axis(value)}{numeric ? '' : '%'}</SvgText>)}
        {[...new Set(ticks)].map(index => <SvgText key={index} x={x(index)} y={layout.height - 6} fontSize={layout.labelSize} fill={colors.muted} textAnchor={ticks.length === 1 ? 'middle' : index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'}>{dateFromKey(points[index].day.day).toLocaleDateString(locale, { month: 'short', day: 'numeric' })}</SvgText>)}
      </Svg></Animated.View>
    </View>}
  </View></GestureDetector>;
}

const styles = StyleSheet.create({
  sweep: { position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' },
  head: { position: 'absolute', left: 0, top: 0, width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
});
