const assert = require('node:assert/strict');
const { load, harness, tick } = require('./check-actions.cjs');
const { widgetSnapshot, widgetURL, parseWidgetURL } = load('src/data/widget-snapshot.ts');
const { FREE_ACCESS, PRO_ACCESS } = load('src/data/pro-access.ts');
const { emptyDraft, habitFromDraft } = load('src/data/habit-draft.ts');
const { applyHabitAction } = load('src/data/habit-actions.ts');
const { dateFromKey, dateKey, addDays } = load('src/data/habit-calendar.ts');
const { createWidgetPublisher, widgetTimeline } = load('src/data/widget-publisher.ts');
const today = dateFromKey('2026-11-09'), day = dateKey(today);
const context = { id: 'widget-test-record', recordedAt: '2026-11-09T12:00:00.000Z', occurredAt: null, timezone: 'UTC', utcOffsetMinutes: 0 };
const habit = (id, fields = {}) => ({ ...habitFromDraft({ ...emptyDraft(), name: 'Private habit', description: 'Private description' }, today, id),
  createdOn: '2026-10-01', notes: { [day]: 'Private note' }, ...fields });
const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
function snapshotChecks() {
  const source = freeze({ habits: [habit('real'), habit('archived', { archived: true }), habit('demo', { demo: true }),
    habit('habit-2', { createdOn: undefined }), habit('workout')], retainedCollections: [] });
  for (const access of [FREE_ACCESS, { status: 'loading' }, { status: 'unavailable' }]) {
    const model = widgetSnapshot(source, access, today);
    assert.equal(model.state, access.status === 'verified' ? 'locked' : 'unavailable');
    assert.deepEqual(model.habits, [], 'Non-Pro or unverified access cannot leak personal widget fields');
    assert.ok(!JSON.stringify(model).includes('Private'));
  }
  let model = widgetSnapshot(source, PRO_ACCESS, today);
  assert.deepEqual(model.habits.map(h => h.id), ['real', 'workout'], 'Stable IDs, active real habits only, including user-created legacy names');
  assert.equal(model.state, 'ready'); assert.equal(model.gridStartsOn, '2026-08-24');
  assert.equal(model.expiresAt, new Date(2026, 10, 10).getTime());
  assert.equal(model.habits[0].grid.length, 84); assert.equal(model.habits[0].grid.slice(-6), 'uuuuuu');
  assert.deepEqual(Object.keys(model.habits[0]).sort(), ['id', 'name', 'icon', 'color', 'grid', 'status', 'amount', 'target', 'unit', 'tracking'].sort());
  assert.ok(!JSON.stringify(model).includes('Private description')); assert.ok(!JSON.stringify(model).includes('Private note'));
  assert.equal(widgetSnapshot({ habits: [], retainedCollections: [] }, PRO_ACCESS, today).state, 'empty');
  const run = habit('run', { repeatDays: [0, 4], checkIns: ['2026-11-02', '2026-11-06', day] });
  model = widgetSnapshot({ habits: [run], retainedCollections: [] }, PRO_ACCESS, today);
  assert.equal(model.habits[0].grid.at(-14), 'c'); assert.equal(model.habits[0].grid.at(-10), 'c');
  assert.equal(model.habits[0].grid.at(-13), 'r', 'Scheduled habits keep rest days distinct from missing reports');
  assert.equal(model.habits[0].status, 'complete');
  const count = habit('count', { tracking: { kind: 'count', target: 8 } });
  let state = { habits: [count], retainedCollections: [] };
  state = applyHabitAction(state, { type: 'record-day', id: 'count', day, value: { kind: 'amount', amount: 3 } }, today, context);
  model = widgetSnapshot(state, PRO_ACCESS, today);
  assert.equal(model.habits[0].status, 'partial'); assert.equal(model.habits[0].amount, 3); assert.equal(model.habits[0].target, 8);
  assert.equal(model.habits[0].grid.at(-7), 'p');
  const quit = habit('quit', { habitType: 'quit', tracking: { kind: 'count', target: 0 } });
  state = { habits: [quit], retainedCollections: [] };
  assert.equal(widgetSnapshot(state, PRO_ACCESS, today).habits[0].status, 'unlogged');
  state = applyHabitAction(state, { type: 'record-day', id: 'quit', day, value: { kind: 'amount', amount: 0 } }, today, context);
  assert.equal(widgetSnapshot(state, PRO_ACCESS, today).habits[0].status, 'complete', 'Quit success requires an explicit zero');
  assert.equal(widgetSnapshot(state, PRO_ACCESS, today).habits[0].amount, 0);
  model = widgetSnapshot({ habits: [habit('measure', { tracking: { kind: 'measure', target: 2.5, unit: 'km' }, checkIns: [day] })], retainedCollections: [] }, PRO_ACCESS, today);
  assert.equal(model.habits[0].status, 'complete'); assert.equal(model.habits[0].amount, null, 'Legacy completion never fabricates a measured amount');
  assert.equal(model.habits[0].unit, 'km');
  // Calendar rollover is local midnight, not a fixed 24-hour duration over DST.
  const previousTZ = process.env.TZ; process.env.TZ = 'America/New_York';
  try {
    for (const [month, dayOfMonth] of [[2, 8], [10, 1]]) {
      const date = new Date(2026, month, dayOfMonth, 12);
      assert.equal(widgetSnapshot(source, PRO_ACCESS, date).expiresAt, new Date(2026, month, dayOfMonth + 1).getTime());
    }
  } finally { if (previousTZ === undefined) delete process.env.TZ; else process.env.TZ = previousTZ; }
  const longHistory = habit('history', { checkIns: Array.from({ length: 800 }, (_, i) => dateKey(addDays(today, -i))) });
  assert.equal(widgetSnapshot({ habits: [longHistory], retainedCollections: [] }, PRO_ACCESS, today).habits[0].grid.length, 84, 'History length does not grow extension payload geometry');
}
function routeChecks() {
  assert.deepEqual(parseWidgetURL(widgetURL()), { screen: 'home' });
  for (const id of ['real', 'Habit 🌿', 'a/b?#', '習慣']) assert.deepEqual(parseWidgetURL(widgetURL(id)), { screen: 'habit', habitId: id });
  for (const url of [undefined, {}, '', 'habittracker://habit/', 'habittracker://habit/%', 'habittracker://habit/%00', 'habittracker://habit/%7f',
    'https://habittracker/habit/real', 'other://habit/real', 'habittracker://habit/real?complete=true', 'habittracker://habit/real#log',
    'habittracker://erase', 'habittracker://home?erase=true', 'habittracker://habit/' + 'a'.repeat(4096)]) assert.equal(parseWidgetURL(url), null);
}
async function linkChecks() {
  function mount(initialURL = Promise.resolve(null)) {
    const h = harness(); let listener, removed = 0, ready = false, targets = [], cleanup;
    const react = { ...h.react, useEffect(effect, deps) { h.react.useEffect(() => { const close = effect(); if (close) cleanup = close; return close; }, deps); } };
    const useLinks = load('src/hooks/use-widget-links.ts', { react, 'react-native': { Linking: {
      getInitialURL: () => initialURL, addEventListener: (type, callback) => { assert.equal(type, 'url'); listener = callback; return { remove: () => removed++ }; },
    } } }).default;
    return { render: () => h.render(() => useLinks(ready, target => targets.push(target))), receive: url => listener({ url }),
      ready(value = true) { ready = value; }, get targets() { return targets; }, resetTargets() { targets = []; },
      unmount() { cleanup(); }, get removed() { return removed; } };
  }
  let resolveInitial;
  let f = mount(new Promise(resolve => { resolveInitial = resolve; }));
  assert.equal(f.render(), false, 'An unresolved startup lookup must not block celebrations or reminder navigation');
  f.receive(widgetURL('live')); resolveInitial(widgetURL('old')); await tick();
  f.render(); assert.deepEqual(f.targets, [], 'Hydration/welcome/covered/busy presentation must finish first');
  f.ready(); f.render(); assert.deepEqual(f.targets, [{ screen: 'habit', habitId: 'live' }], 'Live tap supersedes delayed startup URL');
  assert.equal(f.render(), false);
  f.resetTargets(); f.receive(widgetURL('live')); f.render(); f.render();
  assert.deepEqual(f.targets, [{ screen: 'habit', habitId: 'live' }], 'The same widget remains tappable after returning Home');
  f.receive('https://example.com'); assert.equal(f.render(), false);
  f.ready(false); f.receive(widgetURL('wait')); f.render(); f.resetTargets(); f.ready(); f.render(); f.render();
  assert.deepEqual(f.targets, [{ screen: 'habit', habitId: 'wait' }], 'A queued link uses the latest navigation callback');
  f = mount(Promise.reject(Error('Platform unavailable'))); f.render(); await tick(); assert.equal(f.render(), false, 'Initial URL failure never blocks ordinary startup');
  f = mount(Promise.resolve(widgetURL('cold'))); f.render(); await tick(); f.ready(); f.render(); f.render();
  assert.deepEqual(f.targets, [{ screen: 'habit', habitId: 'cold' }], 'Cold-start URL opens once after readiness');
  f = mount(new Promise(resolve => { resolveInitial = resolve; })); f.render(); f.unmount(); resolveInitial(widgetURL('late')); await tick();
  assert.equal(f.removed, 1); assert.deepEqual(f.targets, [], 'Unmount removes the listener and ignores a late initial URL');
}
async function publicationChecks() {
  const display = { ...widgetSnapshot({ habits: [habit('personal')], retainedCollections: [] }, PRO_ACCESS, today), dark: true, labels: {} };
  let calls = [], resolveDriver;
  const driver = { updateTimeline: entries => calls.push(['timeline', entries]), setConfigurationParameterEnum: (key, options) => calls.push([key, options]) };
  const publisher = createWidgetPublisher(() => new Promise(resolve => { resolveDriver = resolve; }));
  const staleWrite = publisher.publish(display, today); const releaseOld = resolveDriver;
  const locked = { ...display, state: 'locked', habits: [] };
  const newestWrite = publisher.publish(locked, today); resolveDriver(driver); assert.equal(await newestWrite, true);
  releaseOld(driver); assert.equal(await staleWrite, false);
  assert.equal(calls.length, 2); assert.equal(calls[0][1][0].props.state, 'locked'); assert.deepEqual(calls[1], ['habitId', []], 'An older lazy import cannot republish personal data after revocation');
  calls = []; const late = publisher.publish(display, today); publisher.freeze(); resolveDriver(driver);
  assert.equal(await late, false); assert.deepEqual(calls, [], 'Erase freezes all in-flight widget publication');
  assert.equal(await publisher.publish(display, today), false);
  assert.equal(await createWidgetPublisher(async () => null).publish(display, today), false, 'Expo Go/Android safely skip native publishing');
  assert.equal(await createWidgetPublisher(async () => { throw Error('Missing bridge'); }).publish(display, today), false, 'Widget availability never breaks normal habit saving');
  const retry = createWidgetPublisher(async () => driver);
  const pending = retry.publish(display, today); retry.invalidate(); assert.equal(await pending, false);
  assert.equal(await retry.publish(display, today), true, 'Effect replay can publish after invalidation');
  assert.deepEqual(calls[1], ['habitId', [{ name: 'Private habit', value: 'personal' }]]);
  const timeline = widgetTimeline(display, today);
  assert.equal(timeline.length, 2); assert.equal(timeline[1].date.getTime(), display.expiresAt);
  assert.equal(timeline[1].props.state, 'stale'); assert.deepEqual(timeline[1].props.habits, [], 'Midnight replacement contains no old report masquerading as today');
  const expired = widgetTimeline(display, new Date(display.expiresAt + 1));
  assert.equal(expired.length, 1); assert.deepEqual(expired[0].props.habits, []);

  // Run the service at each native boundary without loading Expo UI in Go.
  const nativeWidget = { ...driver }, initial = { ...display, state: 'empty', habits: [] };
  const service = (platform, available) => load('src/services/habit-widget.ts', {
    expo: { requireOptionalNativeModule: name => { assert.equal(name, 'ExpoWidgets'); return available ? {} : null; } },
    'react-native': { Platform: { OS: platform } }, '../widgets/habit-widget': { __esModule: true, default: nativeWidget, initialWidgetDisplay: initial },
  });
  assert.equal(await service('ios', false).loadHabitWidget(), null); assert.equal(await service('android', true).loadHabitWidget(), null);
  assert.equal(await service('ios', true).loadHabitWidget(), nativeWidget);
  calls = []; await service('ios', true).clearWidgetData();
  assert.deepEqual(calls[0][1][0].props.habits, []); assert.deepEqual(calls[1], ['habitId', []]);
  nativeWidget.updateTimeline = () => { throw Error('Native cleanup failed'); };
  await assert.rejects(service('ios', true).clearWidgetData(), /Native cleanup failed/, 'Erasure must not report success if personal widget data could remain');
}
function layoutChecks() {
  const modifiers = Object.fromEntries(['accessibilityElement', 'accessibilityHidden', 'accessibilityLabel', 'containerBackground', 'font', 'foregroundColor', 'frame', 'lineLimit', 'opacity', 'privacySensitive', 'widgetURL']
    .map(name => [name, (...args) => ({ name, args })]));
  const components = Object.fromEntries(['HStack', 'Image', 'RoundedRectangle', 'Spacer', 'Text', 'VStack'].map(name => [name, name]));
  const { HabitWidget, initialWidgetDisplay } = load('src/widgets/habit-widget.tsx', {
    '@expo/ui/swift-ui': components, '@expo/ui/swift-ui/modifiers': modifiers, 'expo-widgets': { createWidget: (name, layout, initial) => {
      assert.equal(name, 'HabitTrackerSmall'); assert.equal(typeof layout, 'function'); assert.equal(initial.habits.length, 0); return {}; } },
  });
  function all(node, type) { if (!node || typeof node !== 'object') return []; if (Array.isArray(node)) return node.flatMap(n => all(n, type));
    return [...(node.type === type ? [node] : []), ...all(node.props?.children, type)]; }
  const one = habit('one'), two = habit('two', { name: 'Second habit', icon: 'emoji', emoji: '🌿' });
  const display = { ...widgetSnapshot({ habits: [one, two], retainedCollections: [] }, PRO_ACCESS, today), dark: true, labels: initialWidgetDisplay.labels };
  for (const id of ['one', 'two']) {
    const tree = HabitWidget(display, { configuration: { habitId: id, showName: true }, date: today });
    const cells = all(tree, 'RoundedRectangle'); assert.equal(cells.length, 84);
    for (const cell of cells) assert.deepEqual(cell.props.modifiers.find(m => m.name === 'frame').args, [{ width: 7, height: 7 }]);
    assert.ok(tree.props.modifiers.some(m => m.name === 'widgetURL' && m.args[0] === widgetURL(id)));
    assert.ok(tree.props.modifiers.some(m => m.name === 'privacySensitive'));
    assert.ok(!JSON.stringify(tree).includes(id === 'one' ? 'Second habit' : 'Private habit'), 'Each configured widget displays exactly one habit');
  }
  let tree = HabitWidget(display, { configuration: { habitId: 'one', showName: false } });
  assert.ok(!JSON.stringify(tree).includes('Private habit'), 'Hide name removes both visible and accessible personal name');
  tree = HabitWidget(display, { configuration: { habitId: 'deleted', showName: true } }); assert.equal(all(tree, 'RoundedRectangle').length, 0);
  tree = HabitWidget(display, { configuration: { habitId: 'one', showName: true }, date: new Date(display.expiresAt) }); assert.equal(all(tree, 'RoundedRectangle').length, 0);
  for (const dark of [true, false]) {
    tree = HabitWidget({ ...display, dark }, { configuration: { habitId: 'one', showName: true } });
    assert.equal(tree.props.modifiers.find(m => m.name === 'containerBackground').args[0], dark ? '#19181D' : '#FFFFFF');
  }
  tree = HabitWidget({ ...display, dark: null }, { colorScheme: 'light', configuration: { habitId: 'one', showName: true } });
  assert.equal(tree.props.modifiers.find(m => m.name === 'containerBackground').args[0], '#FFFFFF', 'System appearance follows the widget environment without waiting for an app launch');
  tree = HabitWidget({ ...display, habits: [{ ...display.habits[0], amount: 3, target: 8, tracking: 'count', status: 'partial' }] }, { configuration: { habitId: 'one', showName: true } });
  assert.ok(JSON.stringify(tree).includes('3/8 · Partial'), 'Numeric progress is displayed without pretending a partial goal is complete');
  const config = require('../app.json').expo, plugin = config.plugins.find(item => item[0] === 'expo-widgets')[1];
  assert.equal(config.scheme, 'habittracker'); assert.equal(plugin.groupIdentifier, 'group.' + config.ios.bundleIdentifier);
  assert.equal(plugin.enableAndroid, false); assert.equal(plugin.enablePushNotifications, false);
  assert.deepEqual(plugin.widgets[0].ios.supportedFamilies, ['systemSmall']);
  assert.equal(plugin.widgets[0].ios.configuration.parameters.habitId.dynamic, true);
}
async function check() {
  snapshotChecks(); routeChecks(); await linkChecks(); await publicationChecks(); layoutChecks();
  console.log('Widget checks passed: bounded private read models, Pro/unknown access, archived/demo exclusion, scheduled-day rules, numeric semantics, local midnight/DST, navigation readiness, publication/erase races, Expo Go fallback, native cleanup failures, per-instance selection, square geometry, privacy, themes and configuration. Native extension acceptance remains pending.');
}
check().catch(error => { console.error(error); process.exitCode = 1; });
