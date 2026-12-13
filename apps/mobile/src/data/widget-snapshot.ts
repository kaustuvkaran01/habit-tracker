import { type HabitSnapshot } from './habit-archive';
import { addDays, dateKey, startOfWeek } from './habit-calendar';
import { dayProgress } from './habit-entries';
import { type Entitlement, canUse } from './pro-access';
import { type HabitIconName } from './habit-types';

export const WIDGET_KIND = 'HabitTrackerSmall';
export const WIDGET_GRID_WEEKS = 12;
export type WidgetHabit = {
  id: string; name: string; icon: HabitIconName; emoji?: string; color: string;
  grid: string; status: ReturnType<typeof dayProgress>['status'];
  amount: number | null; target: number | null; unit: string; tracking: 'yes-no' | 'count' | 'measure';
};
export type WidgetSnapshot = {
  version: 1; state: 'ready' | 'locked' | 'unavailable' | 'empty' | 'stale'; day: string; gridStartsOn: string;
  expiresAt: number; habits: WidgetHabit[];
};
const cellCodes = { complete: 'c', partial: 'p', failed: 'f', unlogged: 'e', unscheduled: 'r', future: 'u' } as const;

// Call with a successfully committed store snapshot. This is an explicitly
// whitelisted, bounded read model: notes, corrections and reward history never
// enter the extension's payload. A widget renders one habit chosen by stable ID.
export function widgetSnapshot(snapshot: HabitSnapshot, access: Entitlement, today: Date): WidgetSnapshot {
  const day = dateKey(today), start = addDays(startOfWeek(today), -7 * (WIDGET_GRID_WEEKS - 1));
  const base = { version: 1 as const, day, gridStartsOn: dateKey(start),
    expiresAt: new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime() };
  if (access.status !== 'verified') return { ...base, state: 'unavailable', habits: [] };
  if (!canUse('widgets', access)) return { ...base, state: 'locked', habits: [] };
  const habits = snapshot.habits.filter(habit => !habit.archived && !habit.demo && (habit.createdOn || !['habit-2', 'workout'].includes(habit.id)))
    .map(habit => {
      const progress = dayProgress(habit, day, day), tracking = progress.configuration.tracking;
      return { id: habit.id, name: habit.name, icon: habit.icon, color: habit.color,
        ...(habit.emoji ? { emoji: habit.emoji } : {}),
        grid: Array.from({ length: WIDGET_GRID_WEEKS * 7 }, (_, index) => cellCodes[dayProgress(habit, dateKey(addDays(start, index)), day).status]).join(''),
        status: progress.status, amount: progress.amount ?? null,
        target: tracking.kind === 'yes-no' ? null : tracking.target ?? 1, unit: tracking.unit ?? '', tracking: tracking.kind };
    });
  return { ...base, state: habits.length ? 'ready' : 'empty', habits };
}

export type WidgetRoute = { screen: 'home' } | { screen: 'habit'; habitId: string };
export function widgetURL(habitId?: string) {
  return habitId ? `habittracker://habit/${encodeURIComponent(habitId)}` : 'habittracker://home';
}
// Links are navigation only. No URL can create, complete, increment or erase a
// habit. Accept only the app's own exact routes; malformed/foreign links are inert.
export function parseWidgetURL(value: unknown): WidgetRoute | null {
  if (typeof value !== 'string' || value.length > 4096) return null;
  if (value === 'habittracker://home') return { screen: 'home' };
  const match = /^habittracker:\/\/habit\/([^/?#]+)$/.exec(value);
  if (!match) return null;
  try {
    const habitId = decodeURIComponent(match[1]);
    return habitId && !/[\u0000-\u001f\u007f]/.test(habitId) ? { screen: 'habit', habitId } : null;
  } catch { return null; }
}
