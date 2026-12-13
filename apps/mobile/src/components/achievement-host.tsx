import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, AppState, BackHandler, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pendingAchievements, type Achievement, type AchievementClaim } from '../data/achievement-events';
import { type Habit } from '../data/habit-types';
import { badgeDesignForCycle, WALLPAPER_ASPECT_RATIO } from '../data/collection-design';
import { type WallpaperEdition, type WallpaperMilestone } from '../data/habit-rewards';
import { useTranslation } from '../i18n/context';
import { feedback } from '../utils/feedback';
import ChampionBadgeViewer from './champion-badge-viewer';
import { CollectionWallpaper, WALLPAPER_TITLES } from './collection-art';
import CollectionPreview, { type CollectionPreviewItem } from './collection-preview';
import Pressable from './haptic-pressable';
import AppIcon from './app-icon';
import { control, layout, radius, space, typeSize } from './design-tokens';
import { ACHIEVEMENT_REVEALS } from './achievement-reveals';
import { useAppPrivacyCovered } from './app-privacy';
import { createThemedStyles, useTheme } from './theme';

type Phase = 'idle' | 'presenting' | 'preparing' | 'ready' | 'error' | 'preview';
type Props = {
  habits: Habit[]; eligible: boolean; saving: boolean; storageError: 'load' | 'save' | null;
  onClaim: (id: string) => Promise<AchievementClaim>; onRetry: () => Promise<boolean>;
  onSelectWallpaper: (id: string, days: WallpaperMilestone, edition: WallpaperEdition) => void;
  // Home places the overlay inside the active screen and routes native back
  // requests to it while the celebration or its preview is open.
  children?: (presentation: ReactNode, onRequestClose: (() => void) | null) => ReactNode;
};
function Spark({ index, progress, color }: { index: number; progress: SharedValue<number>; color: string }) {
  const angle = index / 12 * Math.PI * 2;
  const style = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, progress.value * 4) * (1 - progress.value)), transform: [
    { translateX: Math.cos(angle) * (48 + progress.value * 82) }, { translateY: Math.sin(angle) * (48 + progress.value * 82) }, { rotate: `${index * 30 + progress.value * 70}deg` },
  ] }));
  return <Animated.View pointerEvents="none" accessible={false} style={[sparkStyle, { backgroundColor: color }, style]} />;
}
const sparkStyle = { position: 'absolute' as const, left: '50%' as const, top: '50%' as const, width: 5, height: 9, borderRadius: 2 };

export default function AchievementHost({ habits, eligible, saving, storageError, onClaim, onRetry, onSelectWallpaper, children }: Props) {
  const covered = useAppPrivacyCovered();
  const { t } = useTranslation(), { colors, mode } = useTheme(), styles = useStyles(), insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const queue = useMemo(() => pendingAchievements({ habits, retainedCollections: [] }), [habits]);
  const [current, setCurrent] = useState<Achievement | null>(null), [phase, setPhase] = useState<Phase>('idle');
  const [onscreen, setOnscreen] = useState(false);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const initialReduced = useReducedMotion();
  const [reduced, setReduced] = useState(initialReduced), [retrying, setRetrying] = useState(false), [previewOpen, setPreviewOpen] = useState(false);
  const generation = useRef(0), retryLock = useRef(false);
  const mounted = useRef(true), acquiring = useRef(false), played = useRef(new Set<string>());
  const progress = useSharedValue(1);
  useEffect(() => {
    mounted.current = true;
    const app = AppState.addEventListener('change', state => { setActive(state === 'active'); if (state !== 'active') { cancelAnimation(progress); progress.value = 1; } });
    setActive(AppState.currentState === 'active');
    let live = true, preferenceChanged = false;
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      preferenceChanged = true;
      setReduced(value);
      if (value) { cancelAnimation(progress); progress.value = 1; }
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (live && !preferenceChanged) setReduced(value);
    }).catch(() => { /* Reanimated already supplied the startup preference. */ });
    return () => { live = false; mounted.current = false; app.remove(); motion.remove(); cancelAnimation(progress); };
  }, [progress]);
  useEffect(() => { if (covered) { cancelAnimation(progress); progress.value = 1; } }, [covered, progress]);
  const mayPresent = eligible && active && !covered;
  const mayStartReveal = mayPresent && !saving && !storageError;
  const visible = !!current && mayPresent && phase !== 'preview' && (phase !== 'presenting' || mayStartReveal);
  useEffect(() => {
    if (!visible) setOnscreen(false);
  }, [visible]);
  useEffect(() => {
    if (!mayStartReveal || current || phase !== 'idle' || !queue.length) return;
    progress.value = reduced ? 1 : 0;
    setOnscreen(false);
    setCurrent(queue[0]);
    setPhase('presenting');
  }, [mayStartReveal, current, phase, queue, progress, reduced]);
  useEffect(() => {
    if (!mayStartReveal || !onscreen || !current || phase !== 'presenting' || acquiring.current) return;
    // A queued reward survives an interrupted presentation. Only consume it
    // after the overlay has been laid out inside the active screen.
    acquiring.current = true;
    const operation = ++generation.current;
    setPhase('preparing');
    void onClaim(current.event.id).then(result => {
      if (!mounted.current || operation !== generation.current) return;
      if (result === 'missing') close('next');
      else if (result === 'claimed') setPhase('ready');
      else showClaimError();
    }).catch(() => { if (mounted.current && operation === generation.current) showClaimError(); })
      .finally(() => { if (operation === generation.current) acquiring.current = false; });
  }, [mayStartReveal, onscreen, current, phase, onClaim]);
  function showClaimError() {
    progress.value = 1;
    setPhase('error');
  }
  useEffect(() => {
    if (current && !habits.some(habit => habit.id === current.habit.id && !habit.archived)) { generation.current++; acquiring.current = false; setCurrent(null); setPhase('idle'); setPreviewOpen(false); }
  }, [habits, current]);
  const definition = current ? ACHIEVEMENT_REVEALS[current.event.kind] : ACHIEVEMENT_REVEALS.wallpaper;
  const artStyle = useAnimatedStyle(() => ({ opacity: reduced ? 1 : Math.min(1, 0.3 + progress.value), transform: [
    { translateY: reduced ? 0 : definition.rise * (1 - progress.value) },
    { scale: reduced ? 1 : definition.startScale + (1 - definition.startScale) * progress.value },
    { rotate: `${reduced ? 0 : definition.tilt * (1 - progress.value)}deg` },
  ] }));
  function shown() {
    if (!current || phase !== 'ready') return;
    if (played.current.has(current.event.id)) { progress.value = 1; return; }
    played.current.add(current.event.id);
    feedback('success');
    progress.value = reduced ? 1 : 0;
    if (!reduced) progress.value = withTiming(1, { duration: definition.duration, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System });
  }
  useEffect(() => { if (onscreen && mayPresent && phase === 'ready') shown(); }, [onscreen, mayPresent, phase, reduced, current?.event.id]);
  function close(action: 'next' | 'preview' | 'dismiss') {
    if (!current) return;
    generation.current++; acquiring.current = false; setRetrying(false);
    cancelAnimation(progress); progress.value = 1;
    setOnscreen(false);
    if (action === 'dismiss' && queue.some(item => item.event.id === current.event.id)) {
      void onClaim(current.event.id).catch(() => undefined);
    }
    if (action === 'preview') { setPhase('preview'); setPreviewOpen(true); }
    else { setCurrent(null); setPhase('idle'); }
  }
  useEffect(() => {
    if (!visible) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      close('dismiss');
      return true;
    });
    return () => subscription.remove();
  }, [visible, current?.event.id, onClaim]);
  async function retry() {
    if (retryLock.current) return;
    retryLock.current = true; setRetrying(true);
    const operation = generation.current;
    try {
      if (await onRetry() && mounted.current && operation === generation.current) {
        progress.value = reduced ? 1 : 0;
        setPhase('ready');
      }
    } catch { if (mounted.current && operation === generation.current) setPhase('error'); }
    finally { retryLock.current = false; if (mounted.current && operation === generation.current) setRetrying(false); }
  }
  function closePreview() {
    setPreviewOpen(false);
    if (Platform.OS !== 'ios') { setCurrent(null); setPhase('idle'); }
  }
  if (!current) return children ? children(null, null) : null;
  const badge = current.habit.rewards?.badges.find(item => item.cycle === current.event.cycle);
  const badgeDesign = badge ? badgeDesignForCycle(badge.cycle) : null;
  const previewItem: CollectionPreviewItem = current.event.kind === 'badge' && badge ? { kind: 'badge', badge } : { kind: 'wallpaper', days: current.event.days };
  const wallpaper = current.event.kind === 'wallpaper';
  const artWidth = wallpaper ? Math.max(112, Math.min(172, width - layout.inset * 4, (height - 330) * WALLPAPER_ASPECT_RATIO)) : Math.min(230, width - layout.inset * 4);
  const presentation = <>
    {visible && <View key={current.event.id} testID="achievement-reveal" accessibilityViewIsModal
      onAccessibilityEscape={() => close('dismiss')} onLayout={() => setOnscreen(true)}
      style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View style={styles.top}><Pressable accessibilityRole="button" accessibilityLabel={t('Close')} onPress={() => close('dismiss')} style={styles.close}><AppIcon name="close" size={control.icon} /></Pressable></View>
      <ScrollView style={styles.viewport} contentContainerStyle={styles.scroll} contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled" indicatorStyle={mode === 'dark' ? 'white' : 'black'}>
        <View style={styles.content}>
          <Text style={styles.eyebrow}>{t('A little progress. A lasting reward.')}</Text>
          <Text accessibilityRole="header" style={styles.headline}>{phase === 'error' ? t('Your reward is waiting') : t(definition.title)}</Text>
          <Text style={styles.habit}>{wallpaper ? current.habit.name : badge?.habitName ?? current.habit.name} · {t('{count} days', { count: current.event.days })}</Text>
          <View style={[styles.artStage, { minHeight: (wallpaper ? artWidth / WALLPAPER_ASPECT_RATIO : artWidth) + space.xl }]}>
            {phase === 'ready' && !reduced && Array.from({ length: 12 }, (_, index) => <Spark key={index} index={index} progress={progress} color={index % 2 ? colors.accent : current.habit.color} />)}
            <Animated.View pointerEvents={wallpaper ? 'none' : 'auto'} style={[styles.art, artStyle]}>
              {wallpaper ? <CollectionWallpaper days={current.event.days} width={artWidth} /> : badge && <ChampionBadgeViewer cycle={badge.cycle} size={artWidth} active={onscreen && phase !== 'error'} />}
            </Animated.View>
          </View>
          <Text style={styles.rewardName}>{wallpaper ? t(WALLPAPER_TITLES[current.event.days]) : badgeDesign ? `${t(badgeDesign.name)} · ${t(badgeDesign.virtue)}` : ''}</Text>
          <Text style={styles.description}>{phase === 'error' ? t('Your reward stays in your collection. Try again to celebrate.') : wallpaper ? t('You earned a new wallpaper. Make your progress part of your day.') : t('Ninety days of showing up. This permanent badge is yours to keep.')}</Text>
          {queue.some(item => item.event.id !== current.event.id) && <Text style={styles.small}>{t('More rewards are waiting')}</Text>}
        </View>
        <View style={styles.actions}>
          {phase === 'error' ? <Pressable accessibilityRole="button" accessibilityLabel={t('Retry saving')} disabled={retrying} onPress={retry} style={styles.primary}>
            {retrying ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.primaryText}>{t('Retry saving')}</Text>}
          </Pressable> : phase === 'ready' ? <>
            <Pressable accessibilityRole="button" onPress={() => close('preview')} style={styles.primary}><AppIcon name={wallpaper ? 'wallpaper' : 'share'} size={control.icon} color={colors.onAccent} /><Text style={styles.primaryText}>{t(definition.action)}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => close('next')} style={styles.secondary}><Text style={styles.secondaryText}>{t('Continue')}</Text></Pressable>
          </> : <ActivityIndicator color={colors.accentText} />}
        </View>
      </ScrollView>
    </View>}
    <CollectionPreview visible={previewOpen} habit={current.habit} item={previewItem} onClose={closePreview}
      onDismiss={() => { if (phase === 'preview' && !previewOpen) { setCurrent(null); setPhase('idle'); } }}
      onSelectWallpaper={(days, edition) => onSelectWallpaper(current.habit.id, days, edition)} />
  </>;
  return children ? children(presentation, phase === 'preview' ? closePreview : () => close('dismiss')) : presentation;
}
const useStyles = createThemedStyles(c => StyleSheet.create({
  screen: { ...StyleSheet.absoluteFill, zIndex: 1000, elevation: 1000, backgroundColor: c.background }, top: { width: '100%', maxWidth: layout.content, alignSelf: 'center', paddingHorizontal: layout.inset, paddingTop: space.xs, alignItems: 'flex-end' },
  close: { width: control.touch, height: control.touch, borderRadius: control.touch / 2, backgroundColor: c.control, alignItems: 'center', justifyContent: 'center' },
  viewport: { flex: 1, minHeight: 0 },
  scroll: { flexGrow: 1, paddingHorizontal: layout.inset, paddingVertical: space.md, gap: space.md },
  content: { flexGrow: 1, width: '100%', maxWidth: layout.preview, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', gap: space.md },
  artStage: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  actions: { width: '100%', maxWidth: layout.preview, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', gap: space.xs, minHeight: control.primary + control.touch + space.xs },
  eyebrow: { color: c.accentText, fontSize: typeSize.caption, textAlign: 'center' }, headline: { color: c.text, fontSize: 30, fontWeight: '700', textAlign: 'center' }, habit: { color: c.muted, fontSize: typeSize.label, textAlign: 'center' },
  art: { borderRadius: radius.control, overflow: 'hidden' }, rewardName: { color: c.text, fontSize: typeSize.title, fontWeight: '600', textAlign: 'center' }, description: { color: c.muted, fontSize: typeSize.label, lineHeight: 21, textAlign: 'center' }, small: { color: c.muted, fontSize: typeSize.caption },
  primary: { width: '100%', minHeight: control.primary, borderRadius: radius.primary, padding: space.md, backgroundColor: c.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs }, primaryText: { color: c.onAccent, fontSize: typeSize.action, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  secondary: { minHeight: control.touch, paddingHorizontal: space.md, paddingVertical: space.xs, justifyContent: 'center' }, secondaryText: { color: c.accentText, fontSize: typeSize.label, textAlign: 'center' },
}));
