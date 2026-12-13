const assert = require('node:assert/strict');
const { load, harness, tick } = require('./check-actions.cjs');
const { dateKey, addDays, dateFromKey } = load('src/data/habit-calendar.ts');
const { initializeEntries } = load('src/data/habit-entries.ts');
const { reconcileRewards, startNextRewardCycle, WALLPAPER_MILESTONES } = load('src/data/habit-rewards.ts');
const { applyHabitAction } = load('src/data/habit-actions.ts');
const { enqueueAchievements, acknowledgeAchievements, pendingAchievements, achievementId } = load('src/data/achievement-events.ts');
const { encodeHabits, decodeHabits, HABIT_STORAGE_KEY } = load('src/data/habit-storage.ts');
const { createSampleHabits } = load('src/data/sample-habits.ts');
const { createTranslator } = load('src/i18n/locale.ts');
const { BADGE_SPIN, badgeSpinEasing, projectBadge } = load('src/data/badge-rotation.ts');
const { BADGE_SHAPES } = load('src/data/badge-shapes.ts');
assert.equal(BADGE_SPIN.degrees, 4 * 360);
assert.equal(BADGE_SPIN.duration, 1600);
assert.equal(badgeSpinEasing(0), 0);
assert.equal(badgeSpinEasing(1), 1);
assert.ok(BADGE_SPIN.degrees * badgeSpinEasing(16 / BADGE_SPIN.duration) > 4, 'The opening frame visibly rotates');
for (const { outline } of Object.values(BADGE_SHAPES)) {
  for (const yaw of [0, 90, 180, 270, 360, BADGE_SPIN.degrees]) {
    const frame = projectBadge(yaw, 10, outline);
    assert.ok(frame.matrix.every(Number.isFinite));
    assert.doesNotMatch(frame.rim, /NaN|Infinity/);
  }
  assert.equal(projectBadge(0, 10, outline).front, true);
  const reverse = projectBadge(180, 10, outline);
  assert.equal(reverse.front, false);
  assert.ok(reverse.matrix[0] > 0, 'The reverse lettering is readable');
  assert.notEqual(projectBadge(90, 10, outline).rim, 'M0 0', 'The badge has a visible thickness edge-on');
  assert.equal(projectBadge(BADGE_SPIN.degrees, 10, outline).front, true);
}
const assets = Object.fromEntries(require('node:fs').readdirSync(require('node:path').join(__dirname, '../assets/patches'))
  .map(file => [`../../assets/patches/${file}`, file]));
const { ChampionBadgeFace } = load('src/components/badge-art.tsx', {
  react: { useId: () => 'art', memo: value => value },
  'react-native-svg': { ClipPath: 'ClipPath', Defs: 'Defs', Filter: 'Filter', FeColorMatrix: 'FeColorMatrix', G: 'G', Image: 'Image', Path: 'Path', Text: 'Text' },
  ...assets,
});
for (const cycle of [1, 2, 3, 4, 5, 6]) {
  const prefix = `patch_${cycle}_${cycle * 90}_days_`;
  const lockedFile = Object.values(assets).find(file => file.startsWith(prefix + 'cycle_'));
  assert.ok(lockedFile);
  for (const earned of [true, false]) {
    for (const side of ['front', 'back']) {
      const face = ChampionBadgeFace({ cycle, earned, side });
      const image = all(face, node => node.type === 'Image')[0];
      assert.equal(image.props.href, earned || side === 'front' ? prefix + 'achieved.jpeg' : lockedFile);
      const monochrome = all(face, node => node.type === 'FeColorMatrix');
      assert.equal(monochrome.length, !earned && side === 'front' ? 1 : 0);
      if (monochrome.length) assert.equal(monochrome[0].props.values, '0');
    }
  }
}
const today = dateFromKey('2026-11-08'), day = dateKey(today);
const context = { id: 'achievement-test', recordedAt: '2026-11-08T12:00:00.000Z', occurredAt: null, timezone: 'UTC', utcOffsetMinutes: 0 };
function fixture(count, id = 'practice') {
  return reconcileRewards(initializeEntries({ id, name: 'Practice', description: 'Private habit', color: '#2DCCBC', icon: 'pulse', createdOn: dateKey(addDays(today, -count)), notes: { [day]: 'Private note must never be shared' }, checkIns: Array.from({ length: count }, (_, i) => dateKey(addDays(today, -count + i))) }), today);
}
const snapshot = habit => ({ habits: [habit], retainedCollections: [] });
const before = snapshot(fixture(6));
const after = applyHabitAction(before, { type: 'toggle-check-in', id: 'practice', day }, today, context);
assert.equal(pendingAchievements(before).length, 0); assert.equal(pendingAchievements(after).length, 1);
assert.deepEqual(applyHabitAction(before, { type: 'toggle-check-in', id: 'practice', day }, today, context), after, 'React updater replay generates stable, deterministic delivery records');
const award = pendingAchievements(after)[0];
assert.equal(award.event.id, achievementId('practice', 'wallpaper', 1, 7)); assert.equal(award.event.earnedOn, day);
assert.equal(award.habit.notes, undefined, 'Presentation payload excludes notes and daily records');
assert.equal(award.habit.entries, undefined);
assert.deepEqual(decodeHabits(encodeHabits(after)), after, 'Entries and pending delivery share one validated storage record');
const claimed = acknowledgeAchievements(after, award.event.id);
assert.equal(pendingAchievements(claimed).length, 0); assert.equal(claimed.habits[0].rewards.delivery.handled[0], award.event.id);
assert.equal(acknowledgeAchievements(claimed, award.event.id), claimed, 'Delivery claims are idempotent');
const undo = applyHabitAction(claimed, { type: 'toggle-check-in', id: 'practice', day }, today, { ...context, id: 'undo' });
const redo = applyHabitAction(undo, { type: 'toggle-check-in', id: 'practice', day }, today, { ...context, id: 'redo' });
assert.equal(pendingAchievements(redo).length, 0, 'Undo/redo does not farm a reveal');
const otherBefore = { habits: [...before.habits, fixture(6, 'other')], retainedCollections: [] };
const other = applyHabitAction(otherBefore, { type: 'toggle-check-in', id: 'other', day }, today, context);
assert.equal(pendingAchievements(other)[0].habit.id, 'other', 'Another habit can celebrate its own first milestone');
for (const milestone of WALLPAPER_MILESTONES) {
  let multiple = { habits: ['workout', 'habit-2', 'reading', 'water', 'meditation'].map(id => fixture(milestone - 1, id)), retainedCollections: [] };
  for (const habit of multiple.habits) multiple = applyHabitAction(multiple, { type: 'toggle-check-in', id: habit.id, day }, today, { ...context, id: `${habit.id}:${milestone}` });
  const wallpapers = pendingAchievements(decodeHabits(encodeHabits(multiple))).filter(item => item.event.kind === 'wallpaper');
  assert.deepEqual(new Set(wallpapers.map(item => item.habit.id)), new Set(multiple.habits.map(item => item.id)), `Every personal habit queues its own ${milestone}-day wallpaper, including the former demo names`);
  assert.ok(wallpapers.every(item => item.event.days === milestone));
}
const ninety = applyHabitAction(snapshot(fixture(89)), { type: 'toggle-check-in', id: 'practice', day }, today, context);
assert.deepEqual(pendingAchievements(ninety).map(x => x.event.kind), ['wallpaper', 'badge'], 'Queue the 90-day wallpaper followed by the new badge');
assert.equal(pendingAchievements(acknowledgeAchievements(ninety)).length, 0, 'Quick dismissal consumes the remaining queue');
const cycle2 = startNextRewardCycle(ninety.habits[0], today);
const cycle2End = addDays(today, 90);
let later = initializeEntries({ ...cycle2, entries: undefined, configurationHistory: undefined, checkIns: [...cycle2.checkIns, ...Array.from({ length: 90 }, (_, i) => dateKey(addDays(today, i + 1)))] });
later = reconcileRewards(later, cycle2End);
const repeated = enqueueAchievements(snapshot({ ...cycle2, rewards: { ...cycle2.rewards, delivery: undefined } }), snapshot({ ...later, rewards: { ...later.rewards, delivery: undefined } }), context.recordedAt);
assert.deepEqual(pendingAchievements(repeated).map(x => [x.event.kind, x.event.cycle, x.event.days]),
  [...WALLPAPER_MILESTONES.map(days => ['wallpaper', 2, days]), ['badge', 2, 90]],
  'Every new cycle wallpaper unlock receives its own celebration');
for (const sample of createSampleHabits(today)) {
  const baseline = snapshot({ ...fixture(6, sample.id), demo: true });
  const result = applyHabitAction(baseline, { type: 'toggle-check-in', id: sample.id, day }, today, context);
  assert.equal(pendingAchievements(result).length, 1, 'New unlocks from explicit logging also celebrate on saved sample activities');
}
const legacySeed = fixture(6, 'workout'); delete legacySeed.createdOn; legacySeed.demo = undefined;
assert.equal(pendingAchievements(applyHabitAction(snapshot(legacySeed), { type: 'toggle-check-in', id: 'workout', day }, today, context)).length, 1, 'A legacy activity can celebrate a newly earned wallpaper');
const migrated = decodeHabits(JSON.stringify({ version: 1, habits: [fixture(90)], retainedCollections: [] }));
assert.equal(pendingAchievements(migrated).length, 0, 'Migration, historical reconciliation and startup do not invent pending reveals');
// Missing an early date splits the run; filling that date can cross several
// historical milestones in a single explicit correction.
let rawBack = fixture(10); delete rawBack.entries[dateKey(addDays(today, -5))]; rawBack.checkIns = rawBack.checkIns.filter(x => x !== dateKey(addDays(today, -5))); rawBack.rewards = undefined;
rawBack = reconcileRewards(rawBack, today);
const back = applyHabitAction(snapshot(rawBack), { type: 'toggle-check-in', id: 'practice', day: dateKey(addDays(today, -5)) }, today, context);
assert.ok(pendingAchievements(back).length >= 1, 'Explicit backdated corrections can earn a reveal');
assert.ok(pendingAchievements(back).every(x => x.event.earnedOn < day && x.event.queuedAt === context.recordedAt));
const archived = { ...after, habits: after.habits.map(h => ({ ...h, archived: true, archivedOn: day })) };
assert.equal(pendingAchievements(archived).length, 0, 'Archived/deleted habits do not interrupt the active screen');
for (const mutate of [
 s => { s.habits[0].rewards.delivery.pending[0].id = 'invalid'; },
 s => { s.habits[0].rewards.delivery.pending[0].cycle = 2; },
 s => { s.habits[0].rewards.delivery.pending[0].earnedOn = '2026-02-31'; },
 s => { s.habits[0].rewards.delivery.pending[0].queuedAt = 'invalid'; },
 s => { s.habits[0].rewards.delivery.pending.push(s.habits[0].rewards.delivery.pending[0]); },
 s => { s.habits[0].rewards.delivery.handled.push(s.habits[0].rewards.delivery.pending[0].id); },
 s => { s.habits[0].rewards.wallpapers = []; },
]) { const data = JSON.parse(JSON.stringify(after)); mutate(data); assert.throws(() => decodeHabits(JSON.stringify({ version: 2, ...data })), 'Reject corrupt or unbacked delivery records'); }

function all(node, test) {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(child => all(child, test));
  return [...(test(node) ? [node] : []), ...all(node.props?.children, test)];
}
function player(source, options = {}) {
  const h = harness(), calls = [], timings = [];
  let appListener, motionListener, backListener, latestStore, state = source;
  const useStore = options.storage ? load('src/hooks/use-habit-store.ts', {
    react: h.react, '@react-native-async-storage/async-storage': options.storage,
  }).default : null;
  const props = {
    habits: state.habits, eligible: options.eligible ?? true, saving: false, storageError: null,
    onClaim: async id => {
      calls.push(['claim', id]);
      state = acknowledgeAchievements(state, id);
      props.habits = state.habits;
      return options.fail ? 'failed' : 'claimed';
    },
    onRetry: async () => { calls.push(['retry']); return true; },
    onSelectWallpaper: (...args) => calls.push(['select', ...args]),
  };
  const Host = load('src/components/achievement-host.tsx', {
    './champion-badge-viewer': 'BadgeViewer',
    './app-privacy': { useAppPrivacyCovered: () => options.covered ?? false }, react: h.react,
    'react-native': {
      ActivityIndicator: 'Spinner', ScrollView: 'ScrollView', Text: 'Text', View: 'View', Platform: { OS: 'ios' },
      StyleSheet: { create: value => value, absoluteFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } },
      useWindowDimensions: () => options.window ?? ({ width: 390, height: 844 }),
      AppState: { currentState: 'active', addEventListener: (_event, listener) => { appListener = listener; return { remove() {} }; } },
      BackHandler: { addEventListener: (_event, listener) => { backListener = listener; return { remove() {} }; } },
      AccessibilityInfo: {
        isReduceMotionEnabled: () => options.motionLookup ?? Promise.resolve(options.reduced ?? false),
        addEventListener: (_event, listener) => { motionListener = listener; return { remove() {} }; },
      },
    },
    'react-native-reanimated': {
      __esModule: true, default: { View: 'AnimatedView' }, cancelAnimation() {},
      Easing: { out: value => value, cubic: 'cubic' }, ReduceMotion: { System: 'system' },
      useReducedMotion: () => options.reduced ?? false,
      useSharedValue: value => h.react.useRef({ value }).current,
      useAnimatedStyle: factory => factory(),
      withTiming: (value, config) => { timings.push(config); return value; },
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    '../utils/feedback': { feedback: kind => calls.push(['haptic', kind]) },
    '../i18n/context': { useTranslation: () => ({ t: createTranslator('en'), locale: 'en' }) },
    './collection-art': { ChampionBadgeArt: 'BadgeArt', CollectionWallpaper: 'WallpaperArt',
      WALLPAPER_TITLES: Object.fromEntries(WALLPAPER_MILESTONES.map(days => [days, 'First Spark'])) },
    './collection-preview': 'CollectionPreview', './haptic-pressable': 'Pressable', './app-icon': 'AppIcon',
    './theme': { useTheme: () => ({ colors: {}, mode: 'dark' }), createThemedStyles: factory => () => factory({}) },
  }).default;
  return {
    calls, timings, props,
    render: () => h.render(() => {
      if (useStore) {
        latestStore = useStore(today, { status: 'verified', tier: 'free' });
        props.habits = latestStore.habits;
        props.saving = latestStore.saving;
        props.storageError = latestStore.storageError;
        props.onClaim = latestStore.claimAchievement;
        props.onRetry = latestStore.retryStorage;
      }
      return Host(props);
    }),
    get state() { return latestStore ?? state; }, get store() { return latestStore; },
    app: value => appListener(value), motion: value => motionListener(value), back: () => backListener(),
  };
}
const reveal = tree => all(tree, node => node.props?.testID === 'achievement-reveal')[0];
const preview = tree => all(tree, node => node.type === 'CollectionPreview')[0];
const press = (tree, label) => all(tree, node => node.type === 'Pressable' && (node.props.accessibilityLabel === label
  || all(node, child => child.type === 'Text' && child.props.children === label).length > 0))[0].props.onPress();
async function settle(player) {
  for (let pass = 0; pass < 3; pass++) { player.render(); await tick(); }
  return player.render();
}
async function show(player) {
  const tree = await settle(player);
  assert.ok(reveal(tree), 'An earned reward must render an overlay before being acknowledged');
  reveal(tree).props.onLayout();
  return settle(player);
}
async function check() {
  // The active-screen overlay must work without another UIKit presentation.
  for (const kind of ['wallpaper', 'badge']) {
    let source = kind === 'wallpaper' ? after : ninety;
    if (kind === 'badge') source = acknowledgeAchievements(source, achievementId('practice', 'wallpaper', 1, 90));
    const p = player(source, { motionLookup: new Promise(() => {}) });
    const tree = await settle(p);
    assert.equal(p.calls.length, 0, 'A reveal that has not laid out stays queued');
    assert.equal(all(tree, node => node.type === 'Modal').length, 0, 'A celebration renders inside the existing screen');
    assert.equal(reveal(tree).props.style[0].position, 'absolute');
    await show(p);
    assert.equal(p.timings.at(-1)?.duration, kind === 'badge' ? 520 : 620);
    assert.equal(p.calls.filter(([action]) => action === 'haptic').length, 1);
    reveal(p.render()).props.onLayout(); await settle(p);
    assert.equal(p.timings.length, 1, 'Repeated layout cannot repeat an earned reveal');
  }

  const cramped = player(after, { window: { width: 320, height: 420 } });
  const shortReveal = reveal(await show(cramped));
  assert.equal(shortReveal.props.onStartShouldSetResponder, undefined, 'The overlay must let the scroll view handle touch');
  const rewardScroll = all(shortReveal, node => node.type === 'ScrollView')[0];
  assert.equal(rewardScroll.props.style.flex, 1, 'The viewport is bounded even when artwork and text overflow');
  assert.equal(rewardScroll.props.contentContainerStyle.justifyContent, undefined, 'Scrollable content starts at its top');
  const wallpaperArt = all(rewardScroll, node => node.type === 'AnimatedView' && node.props.children?.type === 'WallpaperArt')[0];
  assert.equal(wallpaperArt.props.pointerEvents, 'none', 'A swipe over the artwork can scroll the reveal');
  assert.ok(all(rewardScroll, node => node.type === 'Text' && node.props.children === 'View wallpaper').length);
  assert.ok(all(rewardScroll, node => node.type === 'Text' && node.props.children === 'Continue').length);
  press(rewardScroll, 'View wallpaper');
  assert.equal(preview(cramped.render()).props.visible, true, 'The preview action still opens after the short reveal');

  const privacy = { covered: true }, held = player(after, privacy);
  assert.equal(reveal(await settle(held)), undefined); assert.equal(held.calls.length, 0);
  privacy.covered = false; await show(held);
  privacy.covered = true; assert.equal(reveal(await settle(held)), undefined);
  privacy.covered = false; await show(held);
  assert.equal(held.timings.length, 1, 'Privacy interruption resumes the same visible reward without repeating feedback');

  const routed = player(other);
  let surface = 'Home', releaseClaim, requestClose;
  routed.props.children = (presentation, onRequestClose) => { requestClose = onRequestClose; return { type: surface, props: { children: presentation } }; };
  const claim = routed.props.onClaim;
  routed.props.onClaim = async id => { await new Promise(resolve => { releaseClaim = resolve; }); return claim(id); };
  let tree = await settle(routed);
  reveal(tree).props.onLayout(); routed.render();
  surface = 'Detail'; tree = routed.render(); assert.equal(tree.type, 'Detail');
  releaseClaim(); await tick(); tree = await settle(routed);
  assert.ok(reveal(tree)); assert.equal(routed.timings.length, 1);
  surface = 'Home'; tree = routed.render(); reveal(tree).props.onLayout(); await settle(routed);
  assert.equal(routed.timings.length, 1, 'Changing screens retains the controller and played identity');
  assert.equal(typeof requestClose, 'function', 'The active drawer can route its native back request to the celebration');

  const sequentialBefore = { habits: [...claimed.habits, fixture(6, 'second')], retainedCollections: [] };
  const sequential = applyHabitAction(sequentialBefore, { type: 'toggle-check-in', id: 'second', day }, today, context);
  assert.deepEqual(pendingAchievements(sequential).map(item => item.habit.id), ['second']);
  const second = player(sequential); await show(second);
  assert.equal(second.timings.length, 1, 'Another activity celebrates after the first activity handled its identical wallpaper');

  const multi = player({ habits: [...after.habits, ...other.habits.filter(habit => habit.id === 'other')], retainedCollections: [] });
  await show(multi); press(multi.render(), 'Close'); tree = await settle(multi);
  assert.equal(pendingAchievements(multi.state)[0].habit.id, 'other', 'Closing one celebration preserves another activity\'s pending unlock');
  assert.ok(reveal(tree)); await show(multi); press(multi.render(), 'Continue');
  assert.equal(reveal(await settle(multi)), undefined); assert.equal(multi.timings.length, 2);

  const newCycle = player(repeated);
  for (const event of pendingAchievements(repeated)) {
    tree = await show(newCycle);
    assert.ok(all(tree, node => node.type === (event.event.kind === 'badge' ? 'BadgeViewer' : 'WallpaperArt')).length);
    press(tree, 'Continue'); await settle(newCycle);
  }
  assert.equal(newCycle.timings.length, WALLPAPER_MILESTONES.length + 1, 'Every wallpaper unlock and the badge animate again in a new cycle');

  let p = player(ninety); tree = await show(p); press(tree, 'Continue'); tree = await show(p);
  assert.ok(all(tree, node => node.type === 'BadgeViewer').length);
  assert.deepEqual(p.timings.map(timing => timing.duration), [620, 520]);
  press(tree, 'View and share badge'); tree = p.render();
  assert.equal(reveal(tree), undefined); assert.equal(preview(tree).props.visible, true);
  assert.equal(preview(tree).props.item.kind, 'badge');
  preview(tree).props.onClose(); tree = p.render(); assert.equal(preview(tree).props.visible, false);
  preview(tree).props.onDismiss(); assert.equal(reveal(await settle(p)), undefined);

  p = player(after); tree = await show(p); press(tree, 'View wallpaper'); tree = p.render();
  assert.equal(preview(tree).props.visible, true);
  preview(tree).props.onSelectWallpaper(7, 'landscape'); assert.ok(p.calls.some(call => call[0] === 'select' && call[1] === 'practice'));

  p = player(after, { eligible: false }); await settle(p); assert.equal(p.calls.length, 0);
  p.props.eligible = true; p.props.saving = true; await settle(p); assert.equal(p.calls.length, 0);
  p.props.saving = false; p.props.storageError = 'save'; await settle(p); assert.equal(p.calls.length, 0);
  p.props.storageError = null; tree = await settle(p); assert.ok(reveal(tree));
  assert.equal(all(tree, node => node.type === 'AnimatedView')[0].props.style[1].opacity, 0.3);
  p.app('background'); await settle(p); assert.equal(p.calls.length, 0, 'Backgrounding before layout keeps the event pending');
  p.app('active'); await show(p);
  p.app('background'); assert.equal(reveal(await settle(p)), undefined);
  p.app('active'); await show(p); assert.equal(p.timings.length, 1);
  assert.equal(p.back(), true); assert.equal(reveal(await settle(p)), undefined, 'Hardware back dismisses the visible reward');

  p = player(after, { reduced: true }); await show(p); assert.equal(p.timings.length, 0, 'Reduce Motion retains static earned artwork');
  let resolveMotion;
  p = player(after, { motionLookup: new Promise(resolve => { resolveMotion = resolve; }) });
  p.render(); p.motion(true); resolveMotion(false); await tick(); tree = await show(p);
  assert.equal(p.timings.length, 0, 'A delayed startup query cannot override a newer motion preference');

  p = player(after, { fail: true }); tree = await show(p);
  assert.equal(p.timings.length, 0); assert.equal(p.calls.filter(call => call[0] === 'haptic').length, 0);
  await press(tree, 'Retry saving'); await settle(p); assert.equal(p.timings.length, 1);
  p = player(after, { fail: true }); tree = await show(p);
  let finishRetry; p.props.onRetry = () => new Promise(resolve => { finishRetry = resolve; });
  const retrying = press(p.render(), 'Retry saving');
  press(p.render(), 'Close'); assert.equal(reveal(await settle(p)), undefined);
  finishRetry(true); await retrying; assert.equal(reveal(await settle(p)), undefined, 'Late retry completion cannot reopen a closed reward');

  // Drive saved check-ins and numeric recording through the real store and
  // overlay together, including a legacy activity and Free access.
  const legacy = { ...fixture(6, 'workout'), createdOn: undefined };
  const water = initializeEntries({ ...fixture(6, 'water'), entries: undefined, configurationHistory: undefined,
    tracking: { kind: 'count', target: 2 } });
  const initial = { habits: [legacy, water], retainedCollections: [] };
  let integratedRaw = encodeHabits(initial);
  const integrated = player(initial, { storage: {
    getItem: async key => key === HABIT_STORAGE_KEY ? integratedRaw : null,
    setItem: async (_key, value) => { integratedRaw = value; },
  } });
  await settle(integrated);
  await integrated.store.actions.toggleCheckIn('workout', day);
  tree = await settle(integrated);
  assert.ok(reveal(tree)); assert.equal(pendingAchievements(decodeHabits(integratedRaw)).length, 1);
  await show(integrated);
  assert.equal(pendingAchievements(decodeHabits(integratedRaw)).length, 0, 'A displayed reveal is acknowledged through the real save path');
  press(integrated.render(), 'Continue'); await settle(integrated);
  await integrated.store.actions.recordDay('water', day, { kind: 'amount', amount: 2 }, 'Keep this note');
  tree = await show(integrated);
  assert.equal(integrated.timings.length, 2, 'Independent Yes/No and Count unlocks animate through the normal store entry points');
  const savedWater = decodeHabits(integratedRaw).habits.find(habit => habit.id === 'water');
  assert.equal(savedWater.notes[day], 'Keep this note');
  assert.equal(savedWater.entries[day].at(-1).value.amount, 2);

  let raw = encodeHabits(before), fail = false;
  const driver = { getItem: async () => raw, setItem: async (_key, value) => { if (fail) throw Error('Full'); raw = value; } };
  function mount() { const h = harness(); const store = load('src/hooks/use-habit-store.ts', { react: h.react, '@react-native-async-storage/async-storage': driver }).default; return () => h.render(() => store(today, { status: 'verified', tier: 'free' })); }
  let render = mount(); render(); await tick(); let store = render(); await tick();
  fail = true; assert.equal(await store.actions.toggleCheckIn('practice', day), false); store = render();
  assert.equal(pendingAchievements(store).length, 1); assert.equal(pendingAchievements(decodeHabits(raw)).length, 0, 'Failed entry save keeps the reveal pending only in memory');
  fail = false; assert.equal(await store.retryStorage(), true); store = render(); assert.equal(pendingAchievements(decodeHabits(raw)).length, 1, 'Retry persists progress and the event together');
  fail = true; assert.equal(await store.claimAchievement(award.event.id), 'failed'); store = render(); assert.equal(pendingAchievements(decodeHabits(raw)).length, 1);
  fail = false; assert.equal(await store.dismissAchievements(), true); store = render(); assert.equal(pendingAchievements(decodeHabits(raw)).length, 0, 'Dismissing after a failed claim still persists its optimistic delivery state');
  assert.equal(await store.claimAchievement(award.event.id), 'missing', 'An already-consumed identity cannot be claimed again');
  render = mount(); render(); await tick(); store = render(); assert.equal(pendingAchievements(store).length, 0, 'Remount after delivery never replays the reveal');
  console.log('Achievement checks passed: independent activity/cycle unlocks, legacy activities, real store-to-overlay Yes/No and Count flows, durable progress/delivery, failed saves/retry, idempotent claims, queue preservation, layout-driven wallpaper/badge motion, screen handoff, previews, backgrounding and Reduce Motion.');
}
check().catch(error => { console.error(error); process.exitCode = 1; });
