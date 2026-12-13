import { type Habit } from './habit-types';
import { type AnalyticsDay, amountSeriesKey } from './habit-analytics';
import { addDays, dateFromKey, dateKey } from './habit-calendar';
import { dayProgress } from './habit-entries';

export type ChartPoint = {
  day: AnalyticsDay;
  value: number | null;
  target: number | null;
  window?: { start: string; end: string; completed: number; scheduled: number };
};

// Preserve every calendar date on the x axis: other units, absent reports and
// unscheduled numeric days are gaps, never compressed dates or invented zeros.
export function analyticsChart(habit: Habit, today: string, days: AnalyticsDay[], historyStart: string | undefined, series: string | null): ChartPoint[] {
  if (series !== null) return days.map(day => {
    const eligible = day.status !== 'unscheduled' && day.status !== 'future' && amountSeriesKey(day) === series;
    return { day, value: eligible ? day.amount ?? null : null, target: eligible ? day.configuration.tracking.target ?? 1 : null };
  });
  return days.map(day => {
    if (day.day >= today || !historyStart) return { day, value: null, target: null };
    const requestedStart = dateKey(addDays(dateFromKey(day.day), -6));
    const start = requestedStart < historyStart ? historyStart : requestedStart;
    let scheduled = 0, completed = 0;
    for (let date = dateFromKey(start); dateKey(date) <= day.day; date = addDays(date, 1)) {
      const result = dayProgress(habit, dateKey(date), today);
      if (result.status === 'unscheduled' || result.status === 'future') continue;
      scheduled++;
      if (result.complete) completed++;
    }
    return { day, value: scheduled ? completed / scheduled * 100 : null, target: null, window: { start, end: day.day, completed, scheduled } };
  });
}

export type PlotPoint = { x: number; y: number };
export function plotSegments(points: (PlotPoint | null)[]): PlotPoint[][] {
  const segments: PlotPoint[][] = [];
  let current: PlotPoint[] = [];
  for (const point of points) {
    if (point) current.push(point);
    else if (current.length) { segments.push(current); current = []; }
  }
  if (current.length) segments.push(current);
  return segments;
}
const coordinate = (n: number) => Number(n.toFixed(3));

export type PlotSpan = { start: PlotPoint; end: PlotPoint; control1: number; control2: number };

// Monotone cubic interpolation. Limit tangents so the curve cannot overshoot
// neighbouring observations, even when their x coordinates are unevenly spaced.
function plotSpans(points: PlotPoint[], smooth: boolean): PlotSpan[] {
  const slopes = points.slice(1).map((p, i) => (p.y - points[i].y) / (p.x - points[i].x));
  const tangents = points.map((_, i) => i === 0 ? slopes[0] ?? 0 : i === points.length - 1 ? slopes[i - 1] : (slopes[i - 1] + slopes[i]) / 2);
  if (smooth) {
    slopes.forEach((slope, i) => {
      if (slope === 0) { tangents[i] = 0; tangents[i + 1] = 0; return; }
      if (tangents[i] * slope < 0) tangents[i] = 0;
      if (tangents[i + 1] * slope < 0) tangents[i + 1] = 0;
      const length = Math.hypot(tangents[i] / slope, tangents[i + 1] / slope);
      if (length > 3) { const scale = 3 / length; tangents[i] *= scale; tangents[i + 1] *= scale; }
    });
  }
  return points.slice(1).map((end, i) => {
    const start = points[i], third = (end.x - start.x) / 3;
    return {
      start, end,
      control1: start.y + (smooth ? tangents[i] : slopes[i]) * third,
      control2: end.y - (smooth ? tangents[i + 1] : slopes[i]) * third,
    };
  });
}

export function plotTrace(points: PlotPoint[], smooth: boolean) {
  const spans = plotSpans(points, smooth);
  const pair = (x: number, y: number) => `${coordinate(x)} ${coordinate(y)}`;
  const path = points.length ? 'M ' + pair(points[0].x, points[0].y) + spans.map(({ start, end, control1, control2 }) => {
    const third = (end.x - start.x) / 3;
    return smooth
      ? ` C ${pair(start.x + third, control1)} ${pair(end.x - third, control2)} ${pair(end.x, end.y)}`
      : ` L ${pair(end.x, end.y)}`;
  }).join('') : '';
  return { path, spans };
}

export function linePath(points: PlotPoint[], smooth: boolean): string {
  return plotTrace(points, smooth).path;
}

// The cubic's horizontal control points are at one and two thirds of the span,
// so x advances linearly within it. A missing span keeps the moving dot hidden.
export function traceYAt(spans: PlotSpan[], x: number): number | null {
  'worklet';
  let first = 0, last = spans.length - 1;
  while (first <= last) {
    const index = (first + last) >>> 1;
    const { start, end, control1, control2 } = spans[index];
    if (x < start.x) last = index - 1;
    else if (x > end.x) first = index + 1;
    else {
      const t = (x - start.x) / (end.x - start.x), u = 1 - t;
      return u * u * u * start.y + 3 * u * u * t * control1 + 3 * u * t * t * control2 + t * t * t * end.y;
    }
  }
  return null;
}

export function targetPath(points: PlotPoint[]): string {
  if (!points.length) return '';
  let path = `M ${coordinate(points[0].x - 3)} ${coordinate(points[0].y)} L ${coordinate(points[0].x)} ${coordinate(points[0].y)}`;
  points.slice(1).forEach((point, i) => {
    const previous = points[i], boundary = coordinate((previous.x + point.x) / 2);
    path += ` H ${boundary} V ${coordinate(point.y)} H ${coordinate(point.x)}`;
  });
  return path + ` H ${coordinate(points[points.length - 1].x + 3)}`;
}

export function chartLayout(width: number, fontScale: number) {
  const scale = Math.max(1, fontScale), left = Math.min(width * 0.46, 44 * scale), right = 14;
  return { left, right, top: 18, bottom: 32 * scale, height: 236 + 34 * (scale - 1), plotWidth: Math.max(1, width - left - right), labelSize: 11 * scale };
}
export function chartIndexAt(x: number, width: number, fontScale: number, count: number) {
  const layout = chartLayout(width, fontScale);
  return count ? Math.max(0, Math.min(count - 1, Math.round((x - layout.left) / layout.plotWidth * (count - 1)))) : -1;
}
