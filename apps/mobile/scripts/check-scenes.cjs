const assert = require('node:assert/strict');
const { load, harness } = require('./check-actions.cjs');
const { applyHabitAction } = load('src/data/habit-actions.ts');
const { dateFromKey, dateKey, addDays, streakDays } = load('src/data/habit-calendar.ts');
const { draftFromHabit, emptyDraft, habitFromDraft } = load('src/data/habit-draft.ts');
const { decodeHabits, encodeHabits } = load('src/data/habit-storage.ts');
const { decodeBackup, encodeBackup } = load('src/data/habit-backup.ts');
const { DEFAULT_STREAK_SCENE, prepareScene, projectScene, SCENE_PITCH, SCENE_YAW, sceneGlowStrength, sceneProgress, STREAK_SCENE_IDS } = load('src/data/streak-scenes.ts');

const today = dateFromKey('2026-11-09');
const draft = { ...emptyDraft(), name: 'Reading', repeatDays: [0, 4] };
const first = { ...habitFromDraft(draft, dateFromKey('2026-11-02'), 'reading'), checkIns: ['2026-11-02', '2026-11-06', '2026-11-09'] };
const second = habitFromDraft({ ...draft, name: 'Workout' }, today, 'workout');
const original = { habits: [first, second], retainedCollections: [] };
assert.equal(decodeHabits(encodeHabits(original)).habits[0].streakScene ?? DEFAULT_STREAK_SCENE, 'ridge');
const edit = { ...draftFromHabit(first), streakScene: 'tidal' };
const selected = applyHabitAction(original, { type: 'update', id: 'reading', draft: edit }, today);
assert.equal(selected.habits[0].streakScene, 'tidal');
assert.equal(selected.habits[1], second, 'A scene belongs to one habit');
assert.deepEqual(selected.habits[0].checkIns, first.checkIns, 'Changing art keeps the completion history intact');
const persisted = JSON.parse(JSON.stringify(selected));
assert.deepEqual(decodeHabits(encodeHabits(selected)), persisted);
assert.deepEqual(decodeBackup(encodeBackup(selected, today)).snapshot, persisted);
assert.equal(draftFromHabit(selected.habits[0]).streakScene, 'tidal');
assert.throws(() => decodeHabits(JSON.stringify({ version: 2, habits: [{ ...first, streakScene: 'constructor' }] })));

function checkProgress(streak, stage, days, goal) {
  const result = sceneProgress(streak);
  assert.deepEqual([result.stage, result.days, result.goal], [stage, days, goal]);
  return result.glow;
}
checkProgress(0, 0, 0, 7);
checkProgress(streakDays(first, today), 1, 8, 10);
assert.equal(streakDays(first, dateFromKey('2026-11-08')), 5, 'Rest days accrue with the next scheduled completion');
checkProgress(streakDays(first, today, '2026-11-10'), 0, 0, 7);
assert.ok(checkProgress(13, 2, 13, 21) > checkProgress(12, 2, 12, 21));
assert.equal(checkProgress(120, 7, 90, 90), 0, 'Finished scenes have no active glow');

assert.ok(checkProgress(75, 6, 75, 90) > 0, 'The 75-day wallpaper does not finish the final 3D stage early');
const pulse = Array.from({ length: 1001 }, (_, index) => sceneGlowStrength(index / 1000));
assert.ok(Math.abs(pulse[0] - 1) < 1e-8, 'The pulse starts at the original intensity');
assert.ok(Math.abs(pulse.at(-1) - pulse[0]) < 1e-8, 'The loop rejoins without a jump');
assert.ok(Math.abs(Math.min(...pulse) - 0.2) < 1e-5);
assert.ok(Math.abs(Math.max(...pulse) - 1.6) < 1e-5);

for (const [kind, goal] of [['count', '5'], ['measure', '2.5']]) {
  const habit = habitFromDraft({ ...emptyDraft(), name: 'Measure progress', trackingKind: kind, target: goal, unit: 'L' }, today, kind);
  let state = { habits: [habit], retainedCollections: [] };
  const log = (amount, id) => {
    state = applyHabitAction(state, { type: 'record-day', id: habit.id, day: dateKey(today), value: { kind: 'amount', amount } }, today,
      { id, recordedAt: today.toISOString(), timezone: 'UTC', utcOffsetMinutes: 0, occurredAt: null });
    return state.habits[0];
  };
  assert.equal(streakDays(log(1, 'partial'), today), 0, 'Partial amounts do not light another day');
  assert.equal(streakDays(log(Number(goal), 'target'), today), 1);
  const overTarget = log(Number(goal) + 1, 'more');
  assert.equal(streakDays(overTarget, today), 1, 'Extra entries on a complete day do not add streak days');
  assert.equal(streakDays(overTarget, addDays(today, 2)), 0, 'A missed scheduled day ends the streak');
}

for (const id of STREAK_SCENE_IDS) {
  const unlit = prepareScene(id, 0, true);
  const complete = prepareScene(id, 7, true);
  assert.deepEqual(unlit.points, complete.points, 'Milestones recolor a stable silhouette');
  assert.notDeepEqual(unlit.colors, complete.colors);
  const faint = prepareScene(id, 1, false, sceneProgress(7).glow);
  const brighter = prepareScene(id, 1, false, sceneProgress(9).glow);
  assert.notDeepEqual(faint.colors, brighter.colors, 'Progress increases the next group’s emissive tint');
  assert.ok(faint.glowSources.length > 0 && faint.glowSources.length <= 3);
  assert.deepEqual(faint.glowSources.map(item => item.center), brighter.glowSources.map(item => item.center));
  assert.ok(brighter.glowSources.every((item, i) => item.radius >= faint.glowSources[i].radius));
  assert.equal(complete.glowSources.length, 0);
  const starting = prepareScene(id, 0, false, sceneProgress(0).glow);
  const startingFrame = projectScene(starting, SCENE_YAW, SCENE_PITCH);
  assert.ok(startingFrame.some(path => path.emissive), 'The first stage visibly marks active faces');
  const finishedFrame = projectScene(complete, SCENE_YAW, SCENE_PITCH);
  assert.ok(finishedFrame.every(path => !path.emissive));

  let peak = 0;
  for (const dark of [true, false]) {
    for (let stage = 0; stage <= 7; stage++) {
      const model = prepareScene(id, stage, dark, stage < 7 ? 0.85 : 0);
      const firstFrame = projectScene(model, SCENE_YAW, SCENE_PITCH);
      assert.deepEqual(projectScene(model, SCENE_YAW + 360, SCENE_PITCH), firstFrame);
      assert.notDeepEqual(projectScene(model, SCENE_YAW + 180, SCENE_PITCH), firstFrame, 'The reverse angle shows a different side');
      assert.equal(firstFrame.every(path => /^M[0-9., ZM]+$/.test(path.d) && !!model.colors[path.color]), true);
      for (let pitch = 8; pitch <= 76; pitch += 4) {
        for (let yaw = 0; yaw < 360; yaw += 5) {
          peak = Math.max(peak, projectScene(model, yaw, pitch).length);
        }
      }
      assert.ok(peak <= model.pathLimit, id + ' exceeds the SVG path budget');
    }
  }
  console.log(id + ': peak ' + peak + '/' + complete.pathLimit + ' paths');
}
function all(node, test) {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(child => all(child, test));
  return [...(test(node) ? [node] : []), ...all(node.props?.children, test)];
}
const motionHarness = harness();
let reducedMotion = false;
let repeats = 0;
let cancellations = 0;
const MotionViewer = load('src/components/streak-scene-viewer.tsx', {
  react: { ...motionHarness.react, memo: value => value, useId: () => 'test-scene' },
  'react-native': { View: 'View', StyleSheet: { create: styles => styles } },
  'react-native-gesture-handler': { GestureDetector: 'GestureDetector', usePanGesture: gesture => gesture },
  'react-native-reanimated': {
    __esModule: true, default: { createAnimatedComponent: value => value },
    Easing: { linear: 'linear', cubic: 'cubic', out: value => value }, ReduceMotion: { System: 'system' },
    useSharedValue: value => motionHarness.react.useRef({ value }).current,
    useReducedMotion: () => reducedMotion, useDerivedValue: fn => ({ value: fn() }),
    withTiming: (value, config) => ({ value, config }),
    withRepeat: (timing, repetitions) => {
      assert.equal(timing.config.duration, 4000);
      assert.equal(repetitions, -1);
      repeats++;
      return 0;
    },
    cancelAnimation: () => { cancellations++; },
  },
  'react-native-svg': { __esModule: true, default: 'Svg', Circle: 'Circle', Defs: 'Defs', Path: 'Path', RadialGradient: 'RadialGradient', Stop: 'Stop' },
  '../i18n/context': { useTranslation: () => ({ t: key => key }) },
}).default;
const renderPulse = value => motionHarness.render(() => MotionViewer({ scene: 'ridge', dark: true, ...sceneProgress(value) }));
renderPulse(7);
assert.equal(repeats, 1, 'An active milestone starts a UI-thread pulse');
renderPulse(9);
assert.equal(repeats, 1, 'Ordinary progress changes keep the same pulse running');
reducedMotion = true;
renderPulse(9);
assert.equal(cancellations, 1);
assert.equal(repeats, 1, 'Reduce Motion uses a static glow');
reducedMotion = false;
renderPulse(9);
assert.equal(repeats, 2);
renderPulse(90);
assert.equal(cancellations, 2, 'Completing the model cancels the pulse');

const h = harness();
const viewerMocks = {
  react: h.react, 'react-native': { View: 'View', Text: 'Text', StyleSheet: { create: s => s }, useWindowDimensions: () => ({ width: 390, height: 700 }) },
  '../components/habit-ui': { Chevron: 'Chevron', HabitIcon: 'HabitIcon', RoundButton: 'RoundButton' },
  '../i18n/context': { useTranslation: () => ({ t: key => key }) }, '../components/haptic-pressable': 'Pressable',
  '../components/theme': { useTheme: () => ({ mode: 'light' }), createThemedStyles: f => () => f({}) },
  '../components/streak-scene-viewer': 'Viewer',
};
const Screen = load('src/screens/streak-scenes-screen.tsx', {
  ...viewerMocks, 'react-native-safe-area-context': { useSafeAreaInsets: () => ({ left: 0, right: 0 }) },
  '../components/app-icon': 'AppIcon', '../components/bottom-drawer': 'BottomDrawer',
}).default;
const changes = [];
const render = () => h.render(() => Screen({ habits: selected.habits, today, active: true, bottomInset: 100, onPickerPresentationChange: state => changes.push(state) }));
let tree = render();
const find = (test) => all(tree, test)[0];
assert.ok(!find(node => node.type === 'ScrollView'), 'Streaks has no scrolling page');
assert.equal(find(node => node.type === 'Viewer').props.scene, 'tidal');
find(node => node.props?.accessibilityLabel === 'Choose a habit').props.onPress();
tree = render();
assert.equal(find(node => node.type === 'BottomDrawer').props.visible, true);
find(node => node.props?.accessibilityLabel === 'Workout').props.onPress();
tree = render();
assert.equal(find(node => node.type === 'Viewer').props.scene, DEFAULT_STREAK_SCENE);
assert.equal(find(node => node.type === 'BottomDrawer').props.visible, false);
find(node => node.type === 'BottomDrawer').props.onDismiss();
assert.deepEqual(changes, [true, false]);

console.log('Scene checks passed: per-habit persistence, scheduled streaks, milestone stages, glow pulse, both themes and full rotation.');
