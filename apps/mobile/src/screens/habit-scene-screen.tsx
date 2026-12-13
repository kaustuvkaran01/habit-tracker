import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Chevron, RoundButton } from '../components/habit-ui';
import { control, layout, radius, space, typeSize } from '../components/design-tokens';
import Pressable from '../components/haptic-pressable';
import StreakSceneViewer from '../components/streak-scene-viewer';
import { createThemedStyles, useTheme } from '../components/theme';
import { streakDays } from '../data/habit-calendar';
import { type Habit } from '../data/habit-types';
import { sceneProgress, STREAK_SCENES, STREAK_SCENE_IDS, type StreakScene } from '../data/streak-scenes';
import useToday from '../hooks/use-today';
import { useTranslation } from '../i18n/context';

export default function HabitSceneScreen({ scene, habit, onChange, onBack }: {
  scene: StreakScene; habit?: Habit; onChange: (scene: StreakScene) => void; onBack: () => void;
}) {
  const { t } = useTranslation();
  const { mode } = useTheme(), styles = useStyles();
  const today = useToday();
  const { stage, glow } = sceneProgress(habit ? streakDays(habit, today, habit.rewards?.cycleStartsOn) : 0);
  const { width, height } = useWindowDimensions();
  const horizontal = width >= 560 && height < 520;
  return <View style={styles.screen}>
    <View style={styles.header}>
      <RoundButton label={t('Back to habit editor')} onPress={onBack}><Chevron direction="left" /></RoundButton>
      <Text accessibilityRole="header" style={styles.title}>{t('Streak scene')}</Text>
      <View style={styles.spacer} />
    </View>
    <View style={[styles.body, horizontal && styles.horizontal]}>
      <View style={styles.preview}>
        <StreakSceneViewer key={scene} scene={scene} stage={stage} glow={glow} dark={mode === 'dark'} />
      </View>
      <View style={[styles.selection, horizontal && styles.sideSelection]}>
        <Text style={styles.hint}>{t('Drag to rotate')}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('Streak scene')} style={styles.choices}>
          {STREAK_SCENE_IDS.map(id => {
            const theme = STREAK_SCENES[id];
            return <Pressable key={id} accessibilityRole="radio" accessibilityState={{ checked: scene === id }} onPress={() => onChange(id)}
              style={[styles.choice, scene === id && styles.selected]}>
              <View style={[styles.swatch, { backgroundColor: mode === 'dark' ? theme.color : theme.lightColor }]} />
              <Text style={styles.label}>{t(theme.name)}</Text>
            </Pressable>;
          })}
        </View>
      </View>
    </View>
  </View>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: layout.inset, paddingTop: space.sm, paddingBottom: space.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs, width: '100%', alignSelf: 'center', maxWidth: layout.content },
  title: { flex: 1, color: colors.text, fontSize: typeSize.title, fontWeight: '700', textAlign: 'center' },
  spacer: { width: control.roundTarget },
  body: { flex: 1, width: '100%', maxWidth: layout.preview, alignSelf: 'center', gap: space.md },
  horizontal: { flexDirection: 'row', maxWidth: layout.content },
  preview: { flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'center' },
  selection: { gap: space.md, alignItems: 'center' },
  sideSelection: { flex: 1, justifyContent: 'center' },
  hint: { color: colors.muted, fontSize: typeSize.compact },
  choices: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.xs },
  choice: { minHeight: control.touch, flexDirection: 'row', alignItems: 'center', gap: space.compact, paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: radius.control, borderWidth: 1, borderColor: colors.controlBorder, backgroundColor: colors.panel },
  selected: { borderColor: colors.accent, backgroundColor: colors.accentPanel },
  swatch: { width: space.xs, height: space.xs, borderRadius: radius.pill },
  label: { flexShrink: 1, color: colors.text, fontSize: typeSize.compact, fontWeight: '600' },
}));
