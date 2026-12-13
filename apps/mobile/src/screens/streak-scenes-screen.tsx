import { useMemo, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { type NativeGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppIcon from '../components/app-icon';
import BottomDrawer from '../components/bottom-drawer';
import { habitChip, layout, radius, space, typeSize } from '../components/design-tokens';
import { Chevron, HabitIcon } from '../components/habit-ui';
import Pressable from '../components/haptic-pressable';
import StreakSceneViewer from '../components/streak-scene-viewer';
import { createThemedStyles, useTheme } from '../components/theme';
import { streakDays } from '../data/habit-calendar';
import { type Habit } from '../data/habit-types';
import { DEFAULT_STREAK_SCENE, sceneProgress, STREAK_SCENES } from '../data/streak-scenes';
import { useTranslation } from '../i18n/context';

export default function StreakScenesScreen({ habits, today, active, pager, bottomInset, onPickerPresentationChange }: {
  habits: Habit[]; today: Date; active: boolean; pager: NativeGesture; bottomInset: number;
  onPickerPresentationChange: (presented: boolean) => void;
}) {
  const { t } = useTranslation();
  const { mode } = useTheme();
  const styles = useStyles(), insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const sideBySide = width >= 560 && height < 520;
  const [selected, setSelected] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const habit = habits.find(item => item.id === selected) ?? habits[0];
  const scene = habit?.streakScene ?? DEFAULT_STREAK_SCENE;
  const streak = useMemo(() => habit ? streakDays(habit, today, habit.rewards?.cycleStartsOn) : 0, [habit, today]);
  const { days, goal, stage, glow } = sceneProgress(streak);
  const color = mode === 'dark' ? STREAK_SCENES[scene].color : STREAK_SCENES[scene].lightColor;
  const heading = <Text accessibilityRole="header" style={styles.heading}>{t('Streaks')}</Text>;
  const habitSelector = habit && <Pressable accessibilityRole="button" accessibilityLabel={t('Choose a habit')}
    accessibilityValue={{ text: habit.name }} accessibilityState={{ expanded: pickerOpen }}
    onPress={() => { onPickerPresentationChange(true); setPickerOpen(true); }} style={styles.selector}>
    <HabitIcon habit={habit} size={habitChip.icon} />
    <Text numberOfLines={1} style={styles.habitName}>{habit.name}</Text>
    <Chevron direction="down" />
  </Pressable>;
  const summary = <View style={styles.summary}>
    <Text accessibilityRole="header" numberOfLines={1} style={styles.name}>{t(STREAK_SCENES[scene].name)}</Text>
    {!sideBySide && <Text style={styles.hint}>{t('Drag to rotate')}</Text>}
    <View accessible accessibilityRole="progressbar" accessibilityLabel={t('Current streak')}
      accessibilityValue={{ min: 0, now: days, max: goal, text: t('{count} days', { count: streak }) }} style={styles.progress}>
      <View style={styles.counter}>
        <AppIcon name="flame" size={17} color={color} />
        {days === goal
          ? <Text style={styles.days}>{t('{count} days', { count: streak })}</Text>
          : <Text style={styles.days}>{t('{value0}', { value0: days })}<Text style={styles.hint}> / {t('{count} days', { count: goal })}</Text></Text>}
      </View>
      <View style={[styles.track, { backgroundColor: `${color}${mode === 'dark' ? '30' : '38'}` }]}>
        <View style={{ height: '100%', width: `${days / goal * 100}%`, borderRadius: radius.pill, backgroundColor: color }} />
      </View>
    </View>
  </View>;
  return <View style={[styles.page, { paddingBottom: bottomInset, paddingLeft: layout.inset + insets.left, paddingRight: layout.inset + insets.right }]}>
    <View style={[styles.content, sideBySide && !!habit && styles.sideBySide]}>
      {habit ? <>
        <View style={[styles.top, sideBySide && styles.compactDetails]}>{heading}{habitSelector}{sideBySide && summary}</View>
        <View style={styles.model}>
          {active && <StreakSceneViewer key={scene} scene={scene} stage={stage} glow={glow} dark={mode === 'dark'} blocks={pager} />}
        </View>
        {!sideBySide && summary}
      </> : <>{heading}<Text style={styles.hint}>{t('Add a habit to get started.')}</Text></>}
    </View>
    <BottomDrawer visible={pickerOpen} label={t('Choose a habit')} onClose={() => setPickerOpen(false)} onDismiss={() => onPickerPresentationChange(false)}>
      <Text accessibilityRole="header" style={styles.heading}>{t('Choose a habit')}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('Habits')} style={styles.choices}>
        {habits.map(item => <Pressable key={item.id} accessibilityRole="radio" accessibilityLabel={item.name} accessibilityState={{ checked: item.id === habit?.id }}
          onPress={() => { setSelected(item.id); setPickerOpen(false); }} style={[styles.choice, item.id === habit?.id && styles.selected]}>
          <HabitIcon habit={item} size={habitChip.icon} />
          <Text style={styles.habitName}>{item.name}</Text>
          {item.id === habit?.id && <AppIcon name="check" size={18} />}
        </Pressable>)}
      </View>
    </BottomDrawer>
  </View>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  page: { flex: 1, minHeight: 0 },
  content: { flex: 1, minHeight: 0, width: '100%', maxWidth: layout.content, alignSelf: 'center', gap: space.xs },
  top: { alignItems: 'center', gap: space.xs },
  sideBySide: { flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: space.md },
  compactDetails: { flex: 1, minWidth: 0, justifyContent: 'center' },
  heading: { color: colors.text, fontWeight: '700', fontSize: typeSize.title, textAlign: 'center' },
  selector: { minHeight: habitChip.height, width: '100%', maxWidth: 248, flexDirection: 'row', gap: space.xs, alignItems: 'center', padding: habitChip.inset, paddingRight: space.sm, borderWidth: 1, borderRadius: radius.pill, borderColor: colors.controlBorder, backgroundColor: colors.panel },
  habitName: { flex: 1, color: colors.text, fontSize: typeSize.label, fontWeight: '600' },
  model: { flex: 1, minHeight: 0, minWidth: 0, alignItems: 'center', justifyContent: 'center' },
  summary: { alignItems: 'center', gap: space.xxs, width: '100%' },
  name: { color: colors.text, fontSize: typeSize.title, fontWeight: '700', textAlign: 'center' },
  hint: { color: colors.muted, fontSize: typeSize.compact, fontWeight: '400', textAlign: 'center' },
  progress: { gap: space.xxs, width: '100%', maxWidth: 272, paddingHorizontal: space.xs, marginTop: space.xxs },
  counter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.compact },
  days: { color: colors.text, fontSize: typeSize.action, fontWeight: '700', fontVariant: ['tabular-nums'] },
  track: { height: space.xs, borderRadius: radius.pill, overflow: 'hidden' },
  choices: { gap: space.xs },
  choice: { minHeight: habitChip.height, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingVertical: space.compact, paddingHorizontal: space.sm, borderRadius: radius.control, borderWidth: 1, borderColor: colors.border },
  selected: { borderColor: colors.accent, backgroundColor: colors.accentPanel },
}));
