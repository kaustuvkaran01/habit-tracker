import { analyticsDays, amountSeriesKey, recoveryPairs } from './habit-analytics';
import { addDays, dateKey, startOfWeek } from './habit-calendar';
import { configurationOn } from './habit-entries';
import { type Habit } from './habit-types';

type Totals = { completed: number; scheduled: number };
type Change = { habitName: string; last: Totals; previous: Totals };
type Suggestion = Totals & { habitName: string; weekday: number };
const sum = (a: Totals, b: Totals): Totals => ({ completed: a.completed + b.completed, scheduled: a.scheduled + b.scheduled });
const changeBy = ({ last, previous }: Change) => Math.abs(last.completed / last.scheduled - previous.completed / previous.scheduled);
const rate = ({ completed, scheduled }: Totals) => completed / scheduled;

export function weeklyReview(habits: Habit[], today: Date, weekStartsOn: 0 | 1) {
  const week = startOfWeek(today, weekStartsOn);
  const end = dateKey(addDays(week, -1));
  const cutoff = dateKey(week);
  const lastStart = dateKey(addDays(week, -7));
  const previousStart = dateKey(addDays(week, -14));
  const recoveryStart = dateKey(addDays(week, -28));
  const suggestionStart = dateKey(addDays(week, -56));
  const todayKey = dateKey(today);
  let last: Totals = { completed: 0, scheduled: 0 };
  let previous: Totals = { completed: 0, scheduled: 0 };
  let biggestChange: Change | null = null;
  let compared = 0;
  let opportunities = 0;
  let recovered = 0;
  let suggestion: Suggestion | null = null;

  for (const habit of habits) {
    if (habit.archived) continue;
    const { closed: finished } = analyticsDays(habit, cutoff, suggestionStart);
    const latest = finished.filter(day => day.day >= lastStart);
    const earlier = finished.filter(day => day.day >= previousStart && day.day < lastStart);
    // Use the same set of habits on each side, preserving their actual due counts.
    if (latest.length && earlier.length) {
      const lastWeek = { completed: latest.filter(day => day.complete).length, scheduled: latest.length };
      const previousWeek = { completed: earlier.filter(day => day.complete).length, scheduled: earlier.length };
      last = sum(last, lastWeek);
      previous = sum(previous, previousWeek);
      compared++;
      const change = { habitName: habit.name, last: lastWeek, previous: previousWeek };
      if (changeBy(change) > (biggestChange ? changeBy(biggestChange) : 0)) biggestChange = change;
    }

    for (const pair of recoveryPairs(finished)) {
      if (pair.next.day < recoveryStart) continue;
      opportunities++;
      if (pair.next.complete) recovered++;
    }

    const current = configurationOn(habit, todayKey);
    const key = amountSeriesKey({ configuration: current });
    const weekdays = Array.from({ length: 7 }, () => ({ completed: 0, scheduled: 0 }));
    for (const day of finished) {
      const { weekday } = day;
      if (!current.repeatDays.includes(weekday) || amountSeriesKey(day) !== key || day.configuration.tracking.target !== current.tracking.target) continue;
      weekdays[day.weekday].scheduled++;
      if (day.complete) weekdays[day.weekday].completed++;
    }
    // A dormant habit has no weekday pattern worth singling out.
    if (!weekdays.some(totals => totals.completed > 0)) continue;
    for (const [weekday, totals] of weekdays.entries()) {
      if (totals.scheduled < 5 || rate(totals) > 0.5) continue;
      if (!suggestion || rate(totals) < rate(suggestion) || (rate(totals) === rate(suggestion) && totals.scheduled > suggestion.scheduled)) {
        suggestion = { habitName: habit.name, weekday, ...totals };
      }
    }
  }
  return {
    end, lastStart, previousStart, last, previous, biggestChange: compared > 1 ? biggestChange : null, suggestion,
    recovery: { recovered, opportunities },
  };
}
