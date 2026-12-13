import { type AchievementDelivery } from './achievement-events';
import { type Habit, type HabitIconName } from './habit-types';
import { addDays, dateFromKey, dateKey, streakCompletions, streakDays } from './habit-calendar';

export const MAX_REWARD_CYCLE = 6;
export const WALLPAPER_MILESTONES = [7, 10, 21, 30, 45, 60, 75, 90] as const;
export type WallpaperMilestone = (typeof WALLPAPER_MILESTONES)[number];
export type WallpaperEdition = 'landscape' | 'quote';
const QUOTE_MILESTONES = [7, 10, 21, 30, 45, 60, 90] as const satisfies readonly WallpaperMilestone[];
export type QuoteWallpaperMilestone = typeof QUOTE_MILESTONES[number];
export function hasQuoteWallpaper(days: unknown): days is QuoteWallpaperMilestone {
  return QUOTE_MILESTONES.some(day => day === days);
}
export type EarnedWallpaper = { days: WallpaperMilestone; cycle: number; earnedOn: string };
export type ChampionBadge = {
  id: string; cycle: number; earnedOn: string; habitName: string; habitColor: string;
  habitIcon: HabitIconName; habitEmoji?: string;
};
export type HabitRewards = {
  cycle: number;
  delivery?: AchievementDelivery;
  cycleStartsOn?: string;
  wallpapers: EarnedWallpaper[];
  badges: ChampionBadge[];
  selectedWallpaper?: WallpaperMilestone;
  selectedWallpaperEdition?: WallpaperEdition;
};
export type RetainedCollection = Pick<Habit, 'id' | 'name' | 'color' | 'icon' | 'emoji'> & { rewards: HabitRewards };

export function isDateKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && dateKey(dateFromKey(value)) === value;
}

export function rewardsFor(habit: Pick<Habit, 'rewards'>): HabitRewards {
  return habit.rewards ?? { cycle: 1, wallpapers: [], badges: [] };
}

// A saved 90-day reward proves eligibility even if that cycle's logs are gone.
export function backfill75DayWallpaper<T extends Pick<Habit, 'rewards'>>(habit: T): T {
  const rewards = habit.rewards;
  if (!rewards) return habit;
  const existing = new Set(rewards.wallpapers.filter(reward => reward.days === 75).map(reward => reward.cycle));
  const additions = rewards.wallpapers.flatMap(reward => reward.days === 90 && reward.cycle <= MAX_REWARD_CYCLE && !existing.has(reward.cycle)
    ? [{ ...reward, days: 75 as const }] : []);
  return additions.length ? { ...habit, rewards: { ...rewards, wallpapers: [...rewards.wallpapers, ...additions] } } : habit;
}

// Scan historical runs too: a missed day never revokes an already-earned reward.
export function reconcileRewards(habit: Habit, today: Date): Habit {
  const rewards = rewardsFor(habit);
  if (rewards.cycle > MAX_REWARD_CYCLE) return habit;
  const earned = new Set(rewards.wallpapers.filter((item) => item.cycle === rewards.cycle).map((item) => item.days));
  const additions: EarnedWallpaper[] = [];
  let championDate: string | undefined;
  for (const run of streakCompletions(habit, today, rewards.cycleStartsOn)) {
    const key = run.end, count = run.days;
    for (const threshold of WALLPAPER_MILESTONES) {
      if (count >= threshold && !earned.has(threshold)) {
        earned.add(threshold);
        additions.push({ days: threshold, cycle: rewards.cycle, earnedOn: key });
      }
    }
    if (count >= 90 && !championDate) championDate = key;
  }
  const existingChampion = rewards.badges.some((badge) => badge.cycle === rewards.cycle);
  const badge: ChampionBadge | undefined = championDate && !existingChampion ? {
    id: `${habit.id}:cycle:${rewards.cycle}`, cycle: rewards.cycle, earnedOn: championDate,
    habitName: habit.name, habitColor: habit.color, habitIcon: habit.icon,
    ...(habit.emoji ? { habitEmoji: habit.emoji } : {}),
  } : undefined;
  if (!additions.length && !badge) return habit;
  return { ...habit, rewards: { ...rewards, wallpapers: [...rewards.wallpapers, ...additions], badges: badge ? [...rewards.badges, badge] : rewards.badges } };
}

export function collectionProgress(habit: Habit | RetainedCollection, today: Date) {
  const rewards = rewardsFor(habit);
  const cycle = Math.min(rewards.cycle, MAX_REWARD_CYCLE);
  const badges = rewards.badges.filter(badge => badge.cycle <= MAX_REWARD_CYCLE);
  const currentStreak = 'checkIns' in habit ? streakDays(habit, today, rewards.cycleStartsOn) : 0;
  const collected = new Set(rewards.wallpapers.map((wallpaper) => wallpaper.days));
  const completedCycle = rewards.cycle > MAX_REWARD_CYCLE || badges.some(badge => badge.cycle === cycle);
  const collectionComplete = completedCycle && cycle === MAX_REWARD_CYCLE;
  const nextCycle = cycle + (completedCycle ? 1 : 0);
  const upcomingCycles = Array.from({ length: MAX_REWARD_CYCLE + 1 - nextCycle }, (_, index) => nextCycle + index);
  const earnedThisCycle = new Set(rewards.wallpapers.filter(item => item.cycle === cycle).map(item => item.days));
  return {
    rewards, cycle, badges, currentStreak, collected, completedCycle, collectionComplete, upcomingCycles,
    canStartNextCycle: completedCycle && !collectionComplete,
    nextMilestone: completedCycle ? undefined : WALLPAPER_MILESTONES.find(day => !earnedThisCycle.has(day)),
    startsTomorrow: !completedCycle && !!rewards.cycleStartsOn && rewards.cycleStartsOn > dateKey(today),
  };
}

export function selectWallpaper<T extends Habit | RetainedCollection>(habit: T, days: WallpaperMilestone, edition: WallpaperEdition = 'landscape'): T {
  const rewards = rewardsFor(habit);
  if (!rewards.wallpapers.some((item) => item.days === days) || (edition === 'quote' && !hasQuoteWallpaper(days))) return habit;
  return { ...habit, rewards: { ...rewards, selectedWallpaper: days, selectedWallpaperEdition: edition } };
}

export function startNextRewardCycle(habit: Habit, today: Date): Habit {
  const reconciled = reconcileRewards(habit, today);
  const rewards = rewardsFor(reconciled);
  if (rewards.cycle >= MAX_REWARD_CYCLE || !rewards.badges.some(badge => badge.cycle === rewards.cycle)) return reconciled;
  return { ...reconciled, rewards: { ...rewards, cycle: rewards.cycle + 1, cycleStartsOn: dateKey(addDays(today, 1)) } };
}
