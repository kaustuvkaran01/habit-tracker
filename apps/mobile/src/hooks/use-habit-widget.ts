import { useEffect, useMemo, useRef } from 'react';
import { type HabitSnapshot } from '../data/habit-archive';
import { type Entitlement, canUse } from '../data/pro-access';
import { widgetSnapshot } from '../data/widget-snapshot';
import { createWidgetPublisher } from '../data/widget-publisher';
import { loadHabitWidget } from '../services/habit-widget';
import { useTranslation } from '../i18n/context';

export default function useHabitWidget(snapshot: HabitSnapshot | null, access: Entitlement, today: Date, ready: boolean, dark: boolean | null) {
  const { t, locale } = useTranslation();
  const publisher = useRef<ReturnType<typeof createWidgetPublisher> | null>(null);
  if (!publisher.current) publisher.current = createWidgetPublisher(loadHabitWidget);
  const permitted = canUse('widgets', access);
  const model = useMemo(() => snapshot || !permitted ? ({ ...widgetSnapshot(snapshot ?? { habits: [], retainedCollections: [] }, access, today), dark,
    labels: { title: t('Home Screen Widgets'), locked: t('Available with Pro'), unavailable: t('Open the app to refresh'),
      empty: t('Choose a habit in Edit Widget'), stale: t('Open the app to refresh'), today: t('Today'), complete: t('Complete'),
      partial: t('Partial'), failed: t('Failed'), unlogged: t('Unlogged'), unscheduled: t('Unscheduled') } }) : null, [snapshot, access, today, dark, locale, permitted]);
  useEffect(() => {
    if ((ready || !permitted) && model) void publisher.current?.publish(model, new Date());
    return () => { publisher.current?.invalidate(); };
  }, [model, ready, permitted]);
  return { prepareForErase() { publisher.current?.freeze(); } };
}
