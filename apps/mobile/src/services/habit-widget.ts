import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import { type WidgetDriver } from '../data/widget-publisher';

export async function loadHabitWidget(): Promise<WidgetDriver | null> {
  // Native module lookup is safe in Expo Go. The UI/widget module must not be
  // evaluated until the development build actually contains ExpoWidgets.
  if (Platform.OS !== 'ios' || !requireOptionalNativeModule('ExpoWidgets')) return null;
  return (await import('../widgets/habit-widget')).default;
}

export async function clearWidgetData() {
  const widget = await loadHabitWidget();
  if (!widget) return;
  const { initialWidgetDisplay } = await import('../widgets/habit-widget');
  // Replace the entire timeline and its personal configuration labels. A reset
  // cannot finish while native cleanup fails, matching other erase data owners.
  widget.updateTimeline([{ date: new Date(), props: initialWidgetDisplay }]);
  widget.setConfigurationParameterEnum('habitId', []);
}
