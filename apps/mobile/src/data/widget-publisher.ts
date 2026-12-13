import { type WidgetSnapshot } from './widget-snapshot';

export type WidgetDisplay = WidgetSnapshot & {
  dark: boolean | null;
  labels: { title: string; locked: string; unavailable: string; empty: string; stale: string;
    complete: string; partial: string; failed: string; unlogged: string; unscheduled: string; today: string };
};
export interface WidgetDriver {
  updateTimeline(entries: { date: Date; props: WidgetDisplay }[]): void;
  setConfigurationParameterEnum(key: 'habitId', options: { name: string; value: string }[]): void;
}
export function widgetTimeline(model: WidgetDisplay, now: Date) {
  // Never relabel yesterday's report as today's success. When the app hasn't
  // refreshed, the next local midnight replaces personal data with an open hint.
  const stale = { ...model, state: 'stale' as const, habits: [] };
  return now.getTime() >= model.expiresAt
    ? [{ date: now, props: stale }]
    : [{ date: now, props: model }, { date: new Date(model.expiresAt), props: stale }];
}
export function createWidgetPublisher(loadDriver: () => Promise<WidgetDriver | null>) {
  let revision = 0, frozen = false;
  return {
    async publish(model: WidgetDisplay, now: Date) {
      if (frozen) return false;
      const current = ++revision;
      try {
        const driver = await loadDriver();
        if (!driver || frozen || revision !== current) return false;
        // All native methods are synchronous. Erase can freeze this owner before
        // clearing native data, even if a lazy import is still resolving.
        driver.updateTimeline(widgetTimeline(model, now));
        driver.setConfigurationParameterEnum('habitId', model.habits.map(habit => ({ name: habit.name, value: habit.id })));
        return true;
      } catch { return false; }
    },
    freeze() { frozen = true; revision++; },
    invalidate() { revision++; },
  };
}
