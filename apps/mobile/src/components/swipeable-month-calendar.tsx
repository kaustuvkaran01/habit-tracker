import { type ComponentRef, useLayoutEffect, useRef, useState } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, ScrollView, StyleSheet, View } from 'react-native';
import { type Habit } from '../data/habit-types';
import { shiftMonth } from '../data/habit-calendar';
import { MonthCalendar } from './habit-views';
import { feedback } from '../utils/feedback';

type SwipeableMonthCalendarProps = {
  habit: Habit;
  month: Date;
  today: Date;
  onChangeMonth: (month: Date) => void;
  onToggle: (key: string) => void;
  onNote: (key: string) => void;
};

export default function SwipeableMonthCalendar({ habit, month, today, onChangeMonth, onToggle, onNote }: SwipeableMonthCalendarProps) {
  const pager = useRef<ComponentRef<typeof ScrollView>>(null);
  const settled = useRef(false);
  const [width, setWidth] = useState(0);
  const monthKey = month.getTime();

  // After a page settles, rebuild the neighbours and re-centre before painting.
  // Arrows, Today, the picker and size changes use this same positioning path.
  useLayoutEffect(() => {
    if (width > 0) pager.current?.scrollTo({ x: width, y: 0, animated: false });
  }, [monthKey, width]);

  function finishSwipe(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (width <= 0 || settled.current) return;
    const page = Math.max(0, Math.min(2, Math.round(event.nativeEvent.contentOffset.x / width)));
    if (page === 1) return;
    settled.current = true;
    feedback('selection');
    onChangeMonth(shiftMonth(month, page - 1));
  }

  function finishDrag(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (width <= 0) return;
    const { contentOffset, targetContentOffset, velocity } = event.nativeEvent;
    // A slow drag can land on a page without producing a momentum-end event.
    // Promote the neighbour to the interactive centre only once it has landed.
    const atPage = Math.abs(contentOffset.x - Math.round(contentOffset.x / width) * width) < 1;
    const staysHere = !targetContentOffset || Math.abs(targetContentOffset.x - contentOffset.x) < 1;
    if (atPage && staysHere && Math.abs(velocity?.x ?? 0) < 0.01) finishSwipe(event);
  }

  return <View style={styles.viewport} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
    {width > 0 ? <ScrollView ref={pager} horizontal pagingEnabled directionalLockEnabled nestedScrollEnabled
      bounces={false} scrollsToTop={false} canCancelContentTouches
      automaticallyAdjustContentInsets={false} showsHorizontalScrollIndicator={false}
      contentOffset={{ x: width, y: 0 }} onScrollBeginDrag={() => { settled.current = false; }}
      onScrollEndDrag={finishDrag} onMomentumScrollEnd={finishSwipe} style={styles.pager}>
      {[-1, 0, 1].map((offset) => <View key={offset} style={{ width }} collapsable={false}
        pointerEvents={offset === 0 ? 'auto' : 'none'}
        accessibilityElementsHidden={offset !== 0} importantForAccessibility={offset === 0 ? 'auto' : 'no-hide-descendants'}>
        <MonthCalendar habit={habit} month={shiftMonth(month, offset)} today={today}
          onToggle={onToggle} onNote={onNote} />
      </View>)}
    </ScrollView> : <MonthCalendar habit={habit} month={month} today={today} onToggle={onToggle} onNote={onNote} />}
  </View>;
}

const styles = StyleSheet.create({
  viewport: { overflow: 'hidden' },
  pager: { flexGrow: 0 },
});
