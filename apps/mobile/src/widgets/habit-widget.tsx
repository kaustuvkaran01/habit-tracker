import { HStack, Image, RoundedRectangle, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityElement, accessibilityHidden, accessibilityLabel, containerBackground, font, foregroundColor, frame, lineLimit, opacity, privacySensitive, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { WIDGET_KIND } from '../data/widget-snapshot';
import { type WidgetDisplay } from '../data/widget-publisher';

export type HabitWidgetConfiguration = { habitId: string; showName: boolean };

// This function runs in the extension's isolated renderer. Keep all values it
// needs inside the function or in serializable props, never app hooks/context.
export function HabitWidget(props: WidgetDisplay, environment: WidgetEnvironment<HabitWidgetConfiguration>) {
  'widget';
  const dark = props.dark ?? environment.colorScheme !== 'light';
  const background = dark ? '#19181D' : '#FFFFFF', text = dark ? '#F1F0F4' : '#211E2A', muted = dark ? '#AFACB8' : '#5A5367';
  const selectedId = environment.configuration?.habitId;
  const habit = props.habits.find(item => item.id === selectedId);
  const stale = props.state === 'stale' || (environment.date ? new Date(environment.date).getTime() >= props.expiresAt : false);
  const message = stale ? props.labels.stale : props.state === 'locked' ? props.labels.locked
    : props.state === 'unavailable' ? props.labels.unavailable : props.labels.empty;
  const url = selectedId && (habit || selectedId !== 'chooseHabit') ? `habittracker://habit/${encodeURIComponent(selectedId)}` : 'habittracker://home';
  const root = [containerBackground(background, 'widget'), widgetURL(url), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'leading' })];
  if (!habit || props.state !== 'ready' || stale) return <VStack alignment="leading" spacing={8} modifiers={root}>
    <Image systemName={props.state === 'locked' ? 'lock' : 'square.grid.3x3.fill'} size={22} color={dark ? '#BBAEFF' : '#6252C1'} />
    <Text modifiers={[font({ size: 14, weight: 'semibold', design: 'rounded' }), foregroundColor(text), lineLimit(2)]}>{props.labels.title}</Text>
    <Text modifiers={[font({ size: 12 }), foregroundColor(muted), lineLimit(3)]}>{message}</Text>
  </VStack>;
  const status = props.labels[habit.status === 'future' ? 'unlogged' : habit.status];
  const amount = habit.tracking !== 'yes-no' && habit.amount !== null ? `${habit.amount}/${habit.target} ${habit.unit}`.trim() : '';
  const progress = amount ? `${amount} · ${status}` : `${props.labels.today}: ${status}`;
  const summary = `${environment.configuration?.showName === false ? props.labels.title : habit.name}, ${progress}`;
  const symbols = {
    pulse: 'waveform.path.ecg', workout: 'dumbbell', book: 'book', moon: 'moon', leaf: 'leaf', target: 'target',
    'habit-briefcase': 'briefcase', 'habit-phone': 'phone', 'habit-cart': 'cart', 'habit-bed': 'bed.double', 'habit-code': 'chevron.left.forwardslash.chevron.right',
    'habit-headphones': 'headphones', 'habit-tools': 'wrench.and.screwdriver', 'habit-mountain': 'mountain.2', 'habit-brain': 'brain', 'habit-medicine': 'pills',
    'habit-laptop': 'laptopcomputer', 'habit-home': 'house', 'habit-graduate': 'graduationcap', 'habit-tooth': 'mouth', 'habit-shower': 'shower',
    'habit-bicycle': 'bicycle', 'habit-heart': 'heart', 'habit-ball': 'basketball', 'habit-run': 'figure.run', 'habit-swim': 'figure.pool.swim',
    'habit-medal': 'medal', 'habit-apple': 'carrot', 'habit-carrot': 'carrot', 'habit-bowl': 'fork.knife', 'habit-coffee': 'cup.and.saucer',
    'habit-water': 'drop', 'habit-glass': 'waterbottle', 'habit-cook': 'frying.pan', 'habit-pizza': 'fork.knife', 'habit-music': 'music.note',
    'habit-camera': 'camera', 'habit-paint': 'paintbrush', 'habit-write': 'pencil', 'habit-film': 'film', 'habit-guitar': 'guitars',
    'habit-money': 'banknote', 'habit-wallet': 'wallet.pass', 'habit-growth': 'chart.line.uptrend.xyaxis', 'habit-coins': 'dollarsign.circle',
    'habit-sun': 'sun.max', 'habit-tree': 'tree', 'habit-paw': 'pawprint', 'habit-cloud': 'cloud', 'habit-alarm': 'alarm', 'habit-smile': 'face.smiling',
    'habit-star': 'star', 'habit-rocket': 'paperplane', 'habit-message': 'message', 'habit-clean': 'bubbles.and.sparkles', 'habit-game': 'gamecontroller',
  } as const;
  return <VStack alignment="leading" spacing={8} modifiers={[...root, privacySensitive(), accessibilityElement('ignore'), accessibilityLabel(summary)]}>
    <HStack spacing={6}>
      {habit.icon === 'emoji' && habit.emoji ? <Text modifiers={[font({ size: 20 })]}>{habit.emoji}</Text>
        : <Image systemName={symbols[habit.icon as keyof typeof symbols] ?? 'sparkles'} size={20} color={habit.color} />}
      {environment.configuration?.showName !== false && <Text modifiers={[font({ size: 14, weight: 'semibold', design: 'rounded' }), foregroundColor(text), lineLimit(1)]}>{habit.name}</Text>}
      <Spacer minLength={0} />
      <Image systemName={habit.status === 'complete' ? 'checkmark.circle.fill' : habit.status === 'partial' ? 'circle.lefthalf.filled' : habit.status === 'failed' ? 'xmark.circle' : 'circle'} size={18} color={habit.color} />
    </HStack>
    <HStack spacing={3} modifiers={[accessibilityHidden(true)]}>
      {Array.from({ length: 12 }, (_, week) => <VStack key={week} spacing={3}>
        {Array.from({ length: 7 }, (_, weekday) => {
          const code = habit.grid[week * 7 + weekday];
          return <RoundedRectangle key={weekday} cornerRadius={2.5} modifiers={[frame({ width: 7, height: 7 }), foregroundColor(habit.color), opacity(code === 'c' ? 1 : code === 'p' ? 0.5 : code === 'u' || code === 'r' ? 0.08 : 0.18)]} />;
        })}
      </VStack>)}
    </HStack>
    <Text modifiers={[font({ size: 11, weight: 'medium' }), foregroundColor(muted), lineLimit(1)]}>{progress}</Text>
  </VStack>;
}

// Gallery/first-launch state contains no sample success or personal data.
export const initialWidgetDisplay: WidgetDisplay = {
  version: 1, state: 'empty', day: '', gridStartsOn: '', expiresAt: Number.MAX_SAFE_INTEGER, habits: [], dark: true,
  labels: { title: 'Habit Tracker', locked: 'Available with Pro', unavailable: 'Open the app to refresh', empty: 'Choose a habit in Edit Widget',
    stale: 'Open the app to refresh', today: 'Today', complete: 'Complete', partial: 'Partial', failed: 'Failed', unlogged: 'Unlogged', unscheduled: 'Unscheduled' },
};
export default createWidget<WidgetDisplay, HabitWidgetConfiguration>(WIDGET_KIND, HabitWidget, initialWidgetDisplay);
