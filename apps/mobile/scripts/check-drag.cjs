const assert = require('node:assert/strict');
const { load, harness, tick } = require('./check-actions.cjs');
function fixture(options = {}) {
  const h = harness(), callbacks = [], drops = [], states = [], haptics = [], pending = [];
  let gesture;
  const positions = { current: options.positions ?? { first: { x: 0, y: 0, width: 300, height: 60 }, middle: { x: 0, y: 60, width: 300, height: 60 }, last: { x: 0, y: 120, width: 300, height: 60 } } };
  const props = { id: options.id ?? 'middle', enabled: options.enabled ?? true, axis: options.axis ?? 'vertical', positions, children: 'Habit',
    onDrop: (...args) => drops.push(args), onDragStateChange: state => states.push(state),
    accessible: true, accessibilityRole: 'adjustable', accessibilityLabel: 'Habit', accessibilityValue: { now: 2, min: 1, max: 3 },
    accessibilityActions: [{ name: 'increment' }], onAccessibilityAction() {},
  };
  const Component = load('src/components/draggable-habit.tsx', {
    react: { ...h.react, useEffect(effect, deps) { h.react.useEffect(() => { const cleanup = effect(); if (cleanup) callbacks.push(cleanup); return cleanup; }, deps); } },
    'react-native': {}, 'react-native-gesture-handler': { GestureDetector: 'GestureDetector', usePanGesture: config => { gesture = config; return config; } },
    'react-native-reanimated': { __esModule: true, default: { View: 'AnimatedView' }, ReduceMotion: { System: 'system' },
      LinearTransition: { duration: value => ({ reduceMotion: mode => ({ duration: value, mode }) }) },
      useSharedValue: value => h.react.useRef({ value }).current, useAnimatedStyle: factory => factory(), withTiming: value => value,
    },
    'react-native-worklets': { scheduleOnRN: (fn, ...args) => options.defer ? pending.push(() => fn(...args)) : fn(...args) },
    '../utils/feedback': { feedback: kind => haptics.push(kind) },
  }).default;
  const render = () => h.render(() => Component(props));
  let tree = render(); tree.props.children.props.onLayout({ nativeEvent: { layout: positions.current[props.id] } });
  return { render, props, positions, drops, states, haptics, get gesture() { return gesture; },
    flush() { while (pending.length) pending.shift()(); }, unmount() { callbacks.forEach(cleanup => cleanup()); } };
}
let f = fixture(), view = f.render().props.children;
assert.equal(f.gesture.activateAfterLongPress, 350); assert.equal(f.gesture.runOnJS, false, 'Drag transforms remain on the UI thread');
assert.equal(view.props.accessibilityRole, 'adjustable'); assert.equal(view.props.onAccessibilityAction, f.props.onAccessibilityAction);
assert.equal(view.props.layout.mode, 'system', 'Row settling respects Reduce Motion');
f.gesture.onActivate(); f.gesture.onUpdate({ translationX: 400, translationY: 60 }); view = f.render().props.children;
assert.deepEqual(view.props.style.at(-1).transform, [{ translateX: 0 }, { translateY: 60 }], 'Settings drags stay vertical');
f.gesture.onDeactivate({ translationX: 400, translationY: 60, canceled: false });
assert.deepEqual(f.drops, [['middle', 'last']]); assert.deepEqual(f.states, [true, false]); assert.deepEqual(f.haptics, ['longPress', 'selection']);
assert.deepEqual(f.render().props.children.props.style.at(-1).transform, [{ translateX: 0 }, { translateY: 0 }]);
f = fixture(); f.gesture.onActivate(); f.gesture.onDeactivate({ translationX: 0, translationY: -60, canceled: true });
assert.equal(f.drops.length, 0); assert.deepEqual(f.states, [true, false]); assert.deepEqual(f.haptics, ['longPress'], 'Cancellation unlocks scrolling without changing order');
f = fixture(); f.gesture.onActivate(); f.gesture.onDeactivate({ translationX: 0, translationY: 0, canceled: false }); assert.equal(f.drops.length, 0);
f = fixture(); f.gesture.onActivate(); f.props.enabled = false; f.render(); f.gesture.onDeactivate({ translationX: 0, translationY: 60, canceled: false });
assert.equal(f.drops.length, 0); assert.deepEqual(f.states, [true, false], 'Disabling during a drag prevents a stale drop');
f = fixture({ enabled: false }); assert.equal(f.gesture.enabled, false); f.gesture.onActivate(); f.gesture.onDeactivate({ translationX: 0, translationY: 60, canceled: false });
assert.equal(f.drops.length, 0); assert.equal(f.haptics.length, 0);
f = fixture({ defer: true }); f.gesture.onActivate(); f.gesture.onDeactivate({ translationX: 0, translationY: 60, canceled: false }); f.unmount(); f.flush();
assert.equal(f.drops.length, 0); assert.deepEqual(f.states, []); assert.equal(f.positions.current.middle, undefined, 'Unmount clears measured positions and ignores late bridge callbacks');
f = fixture({ defer: true }); f.gesture.onActivate(); f.flush(); f.unmount();
assert.deepEqual(f.states, [true, false], 'Unmount during a live drag releases the parent interaction lock');
f = fixture({ axis: 'both', id: 'a', positions: { a: { x: 0, y: 0, width: 100, height: 60 }, b: { x: 100, y: 0, width: 100, height: 60 } } });
assert.equal(f.render().props.children.props.layout, undefined, 'Home keeps its existing layout behavior');
f.gesture.onActivate(); f.gesture.onUpdate({ translationX: 100, translationY: 0 }); assert.equal(f.render().props.children.props.style.at(-1).transform[0].translateX, 100);
f.gesture.onDeactivate({ translationX: 100, translationY: 0, canceled: false }); assert.deepEqual(f.drops, [['a', 'b']], 'Home monthly-grid horizontal dragging is preserved');
async function savedOrder() {
  const { habitFromDraft, emptyDraft } = load('src/data/habit-draft.ts');
  const { encodeHabits, decodeHabits, HABIT_STORAGE_KEY } = load('src/data/habit-storage.ts');
  const { FREE_ACCESS } = load('src/data/pro-access.ts');
  const today = new Date(2026, 10, 8), day = '2026-11-08';
  const make = id => habitFromDraft({ ...emptyDraft(), name: id }, today, id);
  let raw = encodeHabits({ habits: [{ ...make('first'), notes: { [day]: 'Keep my note' } }, { ...make('archived'), archived: true, archivedOn: day }, make('middle'), make('last')], retainedCollections: [] });
  let writes = 0, fail = false;
  const storage = { getItem: async key => key === HABIT_STORAGE_KEY ? raw : null, setItem: async (_key, value) => { writes++; if (fail) throw Error('Disk full'); raw = value; } };
  function mount() {
    const h = harness(), hook = load('src/hooks/use-habit-store.ts', { react: h.react, '@react-native-async-storage/async-storage': storage }).default;
    return () => h.render(() => hook(today, FREE_ACCESS));
  }
  let render = mount(); render(); await tick(); render(); await tick(); let store = render();
  await store.actions.toggleCheckIn('first', day); store = render();
  const before = store.habits, startWrites = writes;
  assert.equal(await store.actions.moveHabitTo('first', 'last'), true); store = render();
  assert.equal(writes, startWrites + 1, 'A long-distance drop persists once rather than replaying arrow actions');
  const order = ['middle', 'archived', 'last', 'first'];
  assert.deepEqual(store.habits.map(habit => habit.id), order);
  for (const habit of store.habits) assert.deepEqual(habit, before.find(previous => previous.id === habit.id), 'Dragging preserves all entries, notes, archives and rewards');
  assert.deepEqual(decodeHabits(raw).habits.map(habit => habit.id), order);
  render = mount(); render(); await tick(); render(); await tick(); store = render();
  assert.deepEqual(store.habits.map(habit => habit.id), order, 'Saved drag order survives reopening the tracker');
  const saved = raw; fail = true;
  assert.equal(await store.actions.moveHabitTo('first', 'middle'), false); store = render();
  assert.equal(store.storageError, 'save'); assert.equal(raw, saved);
  fail = false; assert.equal(await store.retryStorage(), true); store = render();
  assert.equal(store.storageError, null); assert.deepEqual(decodeHabits(raw).habits.map(habit => habit.id), ['first', 'archived', 'middle', 'last']);
  console.log('Drag checks passed: UI-thread vertical/2D motion, target/drop/cancel safety, parent locks, haptics, Reduce Motion, accessibility, one-write ordering, archived slots, history preservation, reload and failed-save retry. Native smoothness remains a device check.');
}
savedOrder().catch(error => { console.error(error); process.exitCode = 1; });
