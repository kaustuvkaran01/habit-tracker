const assert = require('node:assert/strict');
const { load, harness } = require('./check-actions.cjs');
const { createTranslator } = load('src/i18n/locale.ts');
const { emptyDraft, habitFromDraft } = load('src/data/habit-draft.ts');
const { dateFromKey, dateKey, shiftMonth } = load('src/data/habit-calendar.ts');
const today = dateFromKey('2026-11-07');
function all(node, test) {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(child => all(child, test));
  return [...(test(node) ? [node] : []), ...all(node.props?.children, test)];
}
const native = { StyleSheet: { create: value => value }, View: 'View', Text: 'Text', TextInput: 'TextInput', ScrollView: 'ScrollView', Modal: 'Modal', KeyboardAvoidingView: 'KeyboardAvoidingView', Switch: 'Switch', ActivityIndicator: 'ActivityIndicator', Platform: { OS: 'ios' }, Keyboard: { dismiss() {} }, useWindowDimensions: () => ({ fontScale: 1 }) };
const theme = { useTheme: () => ({ colors: { control: '#29282F' }, mode: 'dark' }), createThemedStyles: create => () => create({}) };
async function check() {
  let calls = 0, retries = 0, closes = 0;
  const h = harness();
  const Drawer = load('src/components/habit-entry-drawer.tsx', {
    react: h.react, 'react-native': native, './bottom-drawer': 'BottomDrawer', './app-icon': 'AppIcon', './haptic-pressable': 'Pressable', './habit-ui': { HabitIcon: 'HabitIcon' },
    './app-preferences': { useAppPreferences: () => ({ preferences: { notes: true } }) }, './theme': theme,
    '../i18n/context': { useTranslation: () => ({ t: createTranslator('en'), locale: 'en' }) }, '../utils/feedback': { feedback() {} },
  }).default;
  const props = { visible: true, habit: habitFromDraft({ ...emptyDraft(), name: 'Walking', trackingKind: 'measure', target: '3', unit: 'km' }, today, 'walk'), day: '2026-11-07', today,
    onClose: () => closes++, onSave: async (value, note) => { calls++; assert.deepEqual(value, { kind: 'amount', amount: 2.5 }); assert.equal(note, 'My note'); return false; }, onRetry: async () => { retries++; return true; } };
  const render = () => h.render(() => Drawer(props));
  let tree = render();
  all(tree, node => node.props?.accessibilityLabel === 'Enter total')[0].props.onChangeText('2,5');
  all(tree, node => node.props?.accessibilityLabel === 'Notes')[0].props.onChangeText('My note');
  tree = render();
  const save = all(tree, node => node.type === 'Pressable').at(-1).props.onPress;
  await Promise.all([save(), save()]); tree = render();
  assert.equal(calls, 1, 'A rapid double save records once'); assert.equal(closes, 0, 'A failed write keeps the drawer open');
  assert.ok(all(tree, node => node.type === 'Text').some(node => node.props.children === 'Changes haven’t saved yet.'));
  assert.equal(all(tree, node => node.type === 'TextInput')[0].props.value, '2,5', 'Failed save preserves the amount draft');
  await all(tree, node => node.type === 'Pressable').at(-1).props.onPress();
  assert.equal(calls, 1); assert.equal(retries, 1); assert.equal(closes, 1, 'Retry saves the existing result without replaying the entry');

  const countHabit = { ...props.habit, tracking: { kind: 'count', target: 4 }, entries: { [props.day]: [
    { value: { kind: 'amount', amount: 3 }, configuration: { habitType: 'build', repeatDays: [0,1,2,3,4,5,6], tracking: { kind: 'count', target: 4 } } },
    { value: { kind: 'amount', amount: 4 }, configuration: { habitType: 'build', repeatDays: [0,1,2,3,4,5,6], tracking: { kind: 'count', target: 4 } } },
  ] } };
  const countHarness = harness();
  const CountDrawer = load('src/components/habit-entry-drawer.tsx', {
    react: countHarness.react, 'react-native': native, './bottom-drawer': 'BottomDrawer', './app-icon': 'AppIcon',
    './haptic-pressable': 'Pressable', './habit-ui': { HabitIcon: 'HabitIcon' },
    './app-preferences': { useAppPreferences: () => ({ preferences: { notes: true } }) }, './theme': theme,
    '../i18n/context': { useTranslation: () => ({ t: createTranslator('en'), locale: 'en' }) }, '../utils/feedback': { feedback() {} },
  }).default;
  let savedCount;
  const renderCount = () => countHarness.render(() => CountDrawer({ ...props, habit: countHabit, onClose() {}, onSave: async value => { savedCount = value; return true; } }));
  let countTree = renderCount();
  const press = label => all(countTree, node => node.type === 'Pressable' &&
    (node.props.accessibilityLabel === label || all(node, child => child.type === 'Text' && child.props.children === label).length > 0))[0];
  const amount = () => all(countTree, node => node.type === 'TextInput' && node.props.accessibilityLabel === 'Enter total')[0].props.value;
  assert.equal(press('Undo'), undefined); assert.equal(press('Clear entry'), undefined);
  press('Add one').props.onPress(); countTree = renderCount(); assert.equal(amount(), '5');
  press('Subtract one').props.onPress(); countTree = renderCount(); assert.equal(amount(), '4');
  press('Use previous total (3)').props.onPress(); countTree = renderCount(); assert.equal(amount(), '3');
  press('Remove total').props.onPress(); countTree = renderCount(); assert.equal(amount(), '');
  assert.equal(savedCount, undefined, 'Removing the draft total waits for Save');
  press('Save').props.onPress(); assert.deepEqual(savedCount, { kind: 'clear' });
  await Promise.resolve();

  const cardsHarness = harness();
  const { HabitCards, MonthCalendar } = load('src/components/habit-views.tsx', {
    react: cardsHarness.react, 'react-native': native, './private-modal': 'Modal', './draggable-habit': 'DraggableHabit',
    './haptic-pressable': 'Pressable', './habit-ui': { HabitIcon: 'HabitIcon', Checkmark: 'Checkmark' }, './app-icon': 'AppIcon',
    './app-preferences': { useAppPreferences: () => ({ preferences: {} }) }, './theme': theme,
    '../i18n/context': { useTranslation: () => ({ t: createTranslator('en'), locale: 'en' }) },
  });
  let taps = 0;
  const configuration = { habitType: 'build', repeatDays: [0, 1, 2, 3, 4, 5, 6], tracking: { kind: 'count', target: 2 } };
  const renderCard = habit => cardsHarness.render(() => HabitCards({ habits: [habit], today, onOpen() {}, onToggle(id, day) {
    assert.equal(id, habit.id); assert.equal(day, props.day); taps++;
  } }));
  for (const [count, opacity] of [[0, 0], [1, 0.5], [2, 1], [3, 1], [1, 0.5]]) {
    const habit = { ...countHabit, tracking: configuration.tracking, entries: count === 0 ? {} : { [props.day]: [
      { value: { kind: 'amount', amount: count }, configuration },
    ] } };
    const card = renderCard(habit);
    const button = all(card, node => node.type === 'Pressable' && node.props.accessibilityLabel?.includes('/ 2'))[0];
    assert.ok(button, 'VoiceOver still announces the exact target');
    assert.equal(all(button, node => node.type === 'Text').length, 0);
    const complete = opacity === 1;
    assert.equal(all(button, node => node.type === 'AppIcon' && node.props.name === 'plus').length, complete ? 0 : 1);
    assert.equal(all(button, node => node.type === 'Checkmark').length, complete ? 1 : 0);
    assert.equal(button.props.accessibilityState.checked, complete);
    if (complete) {
      assert.ok(button.props.style.some(style => style?.backgroundColor === habit.color), 'Completed counts have a full-colour fill');
    } else {
      assert.equal(all(button, node => node.type === 'View' && node.props.pointerEvents === 'none')[0].props.style[1].opacity, opacity);
    }
    button.props.onPress();
  }
  assert.equal(taps, 5);
  const measured = renderCard(props.habit);
  assert.equal(all(measured, node => node.type === 'AppIcon' && node.props.name === 'plus').length, 0, 'Measured goals retain their numeric control');

  const recentCount = { ...countHabit, createdOn: props.day, tracking: configuration.tracking, entries: {} };
  const calendarDate = '2026-11-06';
  let openedDay;
  const calendar = MonthCalendar({ habit: recentCount, month: today, today, onToggle: () => assert.fail('Past totals should open the editor'),
    onNote: day => { openedDay = day; } });
  const previousCell = all(calendar, node => node.type === 'Pressable' && node.props.accessibilityLabel.startsWith('Friday, November 6, 2026'))[0];
  assert.equal(previousCell.props.disabled, false);
  assert.equal(previousCell.props.accessibilityHint, 'Enter total');
  assert.match(previousCell.props.accessibilityLabel, /unlogged/i);
  previousCell.props.onPress();
  assert.equal(openedDay, calendarDate);
  const futureCell = all(calendar, node => node.type === 'Pressable' && node.props.accessibilityLabel.startsWith('Sunday, November 8, 2026'))[0];
  assert.equal(futureCell.props.disabled, true);

  const pastHarness = harness();
  const PastEditor = load('src/components/habit-entry-drawer.tsx', {
    react: pastHarness.react, 'react-native': native, './bottom-drawer': 'BottomDrawer', './app-icon': 'AppIcon',
    './haptic-pressable': 'Pressable', './habit-ui': { HabitIcon: 'HabitIcon' }, './theme': theme,
    './app-preferences': { useAppPreferences: () => ({ preferences: { notes: true } }) },
    '../i18n/context': { useTranslation: () => ({ t: createTranslator('en'), locale: 'en' }) }, '../utils/feedback': { feedback() {} },
  }).default;
  let priorValue;
  const renderPast = () => pastHarness.render(() => PastEditor({ ...props, habit: recentCount, day: openedDay, onClose() {},
    onSave: async (value) => { priorValue = value; return true; } }));
  let prior = renderPast();
  assert.equal(all(prior, node => node.type === 'Pressable').at(-1).props.disabled, true, 'Backfill requires an explicit amount');
  const addOne = () => all(prior, node => node.props?.accessibilityLabel === 'Add one')[0].props.onPress();
  addOne();
  prior = renderPast();
  addOne();
  prior = renderPast();
  await all(prior, node => node.type === 'Pressable').at(-1).props.onPress();
  assert.deepEqual(priorValue, { kind: 'amount', amount: 2 });

  const pagerHarness = harness();
  const SwipeCalendar = load('src/components/swipeable-month-calendar.tsx', {
    react: { ...pagerHarness.react, useLayoutEffect: pagerHarness.react.useEffect }, 'react-native': native,
    './habit-views': { MonthCalendar: 'MonthCalendar' }, '../utils/feedback': { feedback() {} },
  }).default;
  let month = shiftMonth(today, 0), monthChanges = 0;
  const renderCalendar = () => pagerHarness.render(() => SwipeCalendar({ habit: recentCount, today, month,
    onChangeMonth: next => { month = next; monthChanges++; }, onToggle() {}, onNote() {} }));
  renderCalendar().props.onLayout({ nativeEvent: { layout: { width: 320 } } });
  let pager = all(renderCalendar(), node => node.type === 'ScrollView')[0];
  const eventAt = (x, targetX = x) => ({ nativeEvent: { contentOffset: { x }, targetContentOffset: { x: targetX }, velocity: { x: 0 } } });
  pager.props.onScrollBeginDrag();
  pager.props.onScrollEndDrag(eventAt(0));
  assert.equal(dateKey(month), '2026-10-01', 'A slow swipe without momentum opens the previous month');
  pager = all(renderCalendar(), node => node.type === 'ScrollView')[0];
  assert.equal(dateKey(all(pager, node => node.type === 'MonthCalendar')[1].props.month), '2026-10-01');
  assert.equal(pager.props.children[1].props.pointerEvents, 'auto', 'The visible month accepts taps');
  pager.props.onMomentumScrollEnd(eventAt(0));
  assert.equal(monthChanges, 1, 'A late momentum event cannot page twice');
  pager.props.onScrollBeginDrag();
  pager.props.onScrollEndDrag(eventAt(450, 640));
  assert.equal(monthChanges, 1, 'An in-flight swipe waits for its final page');
  pager.props.onMomentumScrollEnd(eventAt(640));
  assert.equal(dateKey(month), '2026-11-01');
  assert.equal(monthChanges, 2);

  const formHarness = harness(); calls = 0; retries = 0; closes = 0;
  const Form = load('src/screens/habit-form-screen.tsx', {
    '../components/private-modal': 'Modal',
    '../components/reminders': { useReminders: () => ({ requestPermission: async () => true }) }, '../components/reminder-status': 'ReminderStatus', '../components/pro-upgrade': { useProUpgrade: () => ({ request: () => false, sheet: null }) },
    react: formHarness.react, 'react-native': native, '../components/haptic-pressable': 'Pressable', '../components/habit-color-palette': 'HabitColorPalette', '../components/app-icon': 'AppIcon', '../components/right-drawer': 'RightDrawer', './habit-scene-screen': 'HabitSceneScreen', './habit-icon-screen': 'HabitIconScreen',
    '../components/habit-ui': { HabitIcon: 'HabitIcon', Checkmark: 'Checkmark', Chevron: 'Chevron', RoundButton: 'RoundButton' }, '../components/theme': { ...theme, accentForeground: c => c },
    '../i18n/context': { useTranslation: () => ({ t: createTranslator('en'), locale: 'en' }) }, '../utils/feedback': { feedback() {} },
  }).default;
  const formProps = { onClose: () => closes++, onSave: async draft => { calls++; assert.equal(draft.name, 'My habit'); assert.equal(draft.streakScene, 'beacon'); return false; }, onRetrySave: async () => { retries++; return true; } };
  const renderForm = () => formHarness.render(() => Form(formProps));
  tree = renderForm();
  all(tree, node => node.props?.accessibilityLabel === 'Habit name')[0].props.onChangeText('My habit');
  all(tree, node => node.props?.accessibilityLabel === 'Streak scene')[0].props.onPress();
  tree = renderForm();
  const newScene = all(tree, node => node.type === 'HabitSceneScreen')[0];
  assert.equal(newScene.props.habit, undefined, 'Creation previews the scene before a habit exists');
  newScene.props.onChange('beacon'); newScene.props.onBack();
  tree = renderForm();
  await all(tree, node => node.props?.accessibilityLabel === 'Save new habit')[0].props.onPress();
  tree = renderForm(); assert.equal(closes, 0);
  await all(tree, node => node.props?.accessibilityLabel === 'Save new habit')[0].props.onPress();
  assert.equal(calls, 1, 'Retry after creation failure does not create a duplicate habit');
  assert.equal(retries, 1); assert.equal(closes, 1);
  const sceneDraft = { id: 'practice', name: 'Practice', description: '', color: '#FA6C70', icon: 'pulse', checkIns: [], notes: {}, streakScene: 'beacon' };
  const editHarness = harness();
  const EditForm = load('src/screens/habit-form-screen.tsx', {
    '../components/private-modal': 'Modal',
    '../components/reminders': { useReminders: () => ({ requestPermission: async () => true }) },
    '../components/reminder-status': 'ReminderStatus', '../components/pro-upgrade': { useProUpgrade: () => ({ request: () => true, sheet: null }) },
    react: editHarness.react, 'react-native': native, '../components/haptic-pressable': 'Pressable', '../components/habit-color-palette': 'HabitColorPalette',
    '../components/app-icon': 'AppIcon', '../components/right-drawer': 'RightDrawer', './habit-icon-screen': 'HabitIconScreen', './habit-scene-screen': 'HabitSceneScreen',
    '../components/habit-ui': { HabitIcon: 'HabitIcon', Checkmark: 'Checkmark', Chevron: 'Chevron', RoundButton: 'RoundButton' },
    '../components/theme': { ...theme, accentForeground: color => color },
    '../i18n/context': { useTranslation: () => ({ t: createTranslator('en'), locale: 'en' }) }, '../utils/feedback': { feedback() {} },
  }).default;
  let savedScene;
  const renderEdit = () => editHarness.render(() => EditForm({ initialHabit: sceneDraft, onClose() {}, onSave: async draft => { savedScene = draft.streakScene; return true; } }));
  tree = renderEdit();
  all(tree, node => node.props?.accessibilityLabel === 'Streak scene')[0].props.onPress();
  tree = renderEdit();
  assert.equal(all(tree, node => node.type === 'HabitSceneScreen')[0].props.scene, 'beacon');
  all(tree, node => node.type === 'HabitSceneScreen')[0].props.onChange('tidal');
  tree = renderEdit();
  assert.equal(all(tree, node => node.type === 'HabitSceneScreen')[0].props.scene, 'tidal');
  all(tree, node => node.type === 'HabitSceneScreen')[0].props.onBack();
  assert.equal(savedScene, undefined, 'Choosing a scene previews it without saving the edit');
  tree = renderEdit();
  await all(tree, node => node.props?.accessibilityLabel === 'Save habit changes')[0].props.onPress();
  assert.equal(savedScene, 'tidal');

  const { choiceGrid, control, space } = load('src/components/design-tokens.ts');
  const { HABIT_COLORS } = load('src/data/habit-draft.ts');
  const paletteHarness = harness(); let selectedColor;
  const Palette = load('src/components/habit-color-palette.tsx', {
    react: paletteHarness.react, 'react-native': native, './haptic-pressable': 'Pressable', './theme': theme,
    '../i18n/context': { useTranslation: () => ({ t: createTranslator('en'), locale: 'en' }) },
  }).default;
  const paletteProps = { value: HABIT_COLORS[0], onChange: color => { selectedColor = color; }, label: 'Habit color' };
  const renderPalette = () => paletteHarness.render(() => Palette(paletteProps));
  for (const width of [180, 248, 288, 320, 361, 416, 600]) {
    tree = renderPalette(); tree.props.onLayout({ nativeEvent: { layout: { width } } }); tree = renderPalette();
    const radios = all(tree, n => n.props?.accessibilityRole === 'radio'), geometry = choiceGrid(width);
    assert.equal(radios.length, 21);
    assert.ok(geometry.columns * geometry.size + (geometry.columns - 1) * space.xxs <= width + 0.001, 'Colour choices fit their available width');
    assert.ok(radios.every(n => n.props.style[1].width >= control.touch && n.props.style[1].height >= control.touch), 'Dense palette never shrinks its touch targets');
    assert.ok(radios.every(n => n.props.style[1].width <= control.primary), 'Tablet swatches stop growing');
  }
  all(tree, n => n.props?.accessibilityRole === 'radio')[3].props.onPress(); assert.equal(selectedColor, HABIT_COLORS[3]);
  paletteProps.value = selectedColor; tree = renderPalette();
  assert.equal(all(tree, n => n.props?.accessibilityState?.checked).length, 1, 'Selection still identifies exactly one colour');
  paletteProps.disabled = true; tree = renderPalette();
  assert.ok(all(tree, n => n.props?.accessibilityRole === 'radio').every(n => n.props.disabled && n.props.accessibilityState.disabled), 'Save/export busy states disable the shared palette');

  console.log('Entry/form UI checks passed: decimal drafts, atomic value/note submission, duplicate-save protection, failed saves remain open, retained drafts and retry without duplicate entries/habits, responsive colour choice geometry, selection and disabled targets.');
}
check().catch(error => { console.error(error); process.exitCode = 1; });
