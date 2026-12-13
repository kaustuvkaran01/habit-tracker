import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { dateFromKey } from '../data/habit-calendar';
import { type Habit } from '../data/habit-types';
import { weeklyReview } from '../data/weekly-review';
import { useTranslation } from '../i18n/context';
import { weekdayNames } from '../i18n/locale';
import AppIcon from './app-icon';
import { control, radius, space, typeSize } from './design-tokens';
import Pressable from './haptic-pressable';
import { createThemedStyles, useTheme } from './theme';

export default function WeeklyReviewCard({ habits, today, weekStartsOn }: { habits: Habit[]; today: Date; weekStartsOn: 0 | 1 }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, locale } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const review = useMemo(() => weeklyReview(habits, today, weekStartsOn), [habits, today, weekStartsOn]);
  const { last, previous, biggestChange, recovery, suggestion } = review;
  const comparison = last.scheduled > 0;
  const hasDetails = comparison || recovery.opportunities > 0 || suggestion !== null;
  const lastCount = t('{value0} of {value1} scheduled days', { value0: last.completed, value1: last.scheduled });
  const previousCount = t('{value0} of {value1} scheduled days', { value0: previous.completed, value1: previous.scheduled });
  const lastEnd = dateFromKey(review.end);
  const previousStart = dateFromKey(review.previousStart);
  const format = (date: Date, boundary?: Date) => date.toLocaleDateString(locale, {
    month: 'short', day: 'numeric', ...(boundary && boundary.getFullYear() !== date.getFullYear() ? { year: 'numeric' } : {}),
  });

  const heading = <>
    <AppIcon name="calendar" size={control.icon} color={colors.accentText} />
    <View style={styles.headerCopy}>
      <Text style={styles.heading}>{t('Weekly Review')}</Text>
      <Text style={styles.caption}>{comparison
        ? t('{value0} last week · {value1} the week before', { value0: lastCount, value1: previousCount })
        : t('A comparison appears once the same habits have scheduled days in two full weeks.')}</Text>
    </View>
  </>;
  return <View style={styles.card}>
    {hasDetails ? <Pressable onPress={() => setExpanded(value => !value)} accessibilityRole="button" accessibilityState={{ expanded }}
      style={styles.header}>
      {heading}
      <AppIcon name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.accentText} />
    </Pressable> : <View style={styles.header}>{heading}</View>}
    {hasDetails && expanded && <View style={styles.details}>
      {comparison && <View style={styles.item}>
        <Text style={styles.caption}>{format(previousStart, lastEnd)} – {format(lastEnd, previousStart)}</Text>
        {biggestChange && <>
          <Text style={styles.label}>{t('Biggest change')} · {biggestChange.habitName}</Text>
          <Text style={styles.body}>{t('{value0} last week · {value1} the week before', {
            value0: t('{value0} of {value1} scheduled days', { value0: biggestChange.last.completed, value1: biggestChange.last.scheduled }),
            value1: t('{value0} of {value1} scheduled days', { value0: biggestChange.previous.completed, value1: biggestChange.previous.scheduled }),
          })}</Text>
        </>}
      </View>}
      {recovery.opportunities > 0 && <View style={styles.item}>
        <Text style={styles.label}>{t('Bounce back')}</Text>
        <Text style={styles.body}>{t('After a miss, you completed the next scheduled day {value0} out of {value1} times.', {
          value0: recovery.recovered, value1: recovery.opportunities,
        })}</Text>
        <Text style={styles.caption}>{t('Last 4 full weeks')}</Text>
      </View>}
      {suggestion && <View style={styles.item}>
        <Text style={styles.label}>{t('Schedule suggestion')} · {suggestion.habitName}</Text>
        <Text style={styles.body}>{t('{value0}: {value1} of {value2} scheduled days completed. Would a different time or day work better?', {
          value0: weekdayNames(locale)[suggestion.weekday], value1: suggestion.completed, value2: suggestion.scheduled,
        })}</Text>
        <Text style={styles.caption}>{t('Last 8 full weeks')}</Text>
      </View>}
    </View>}
  </View>;
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  card: { backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.border, borderRadius: radius.card },
  header: { minHeight: control.touch, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  headerCopy: { flex: 1, gap: space.xxs },
  heading: { color: colors.text, fontSize: typeSize.action, fontWeight: '700' },
  details: { paddingHorizontal: space.md, paddingBottom: space.md, gap: space.sm },
  item: { paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, gap: space.xxs },
  label: { color: colors.text, fontSize: typeSize.label, fontWeight: '600' },
  body: { color: colors.text, fontSize: typeSize.label },
  caption: { color: colors.muted, fontSize: typeSize.compact },
}));
