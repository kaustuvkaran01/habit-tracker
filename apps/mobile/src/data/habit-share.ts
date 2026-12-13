import { type Habit } from './habit-types';
import { dateKey, repeatLabel, streakDays } from './habit-calendar';

export type ShareAppearance = {
  theme: 'dark' | 'light'; color: string;
  showCompletion: boolean; showDescription: boolean; showStreak: boolean;
};

export function initialShareAppearance(habit: Habit): ShareAppearance {
  return { theme: 'dark', color: habit.color, showCompletion: true, showDescription: true, showStreak: false };
}

export function mixHexColors(base: string, accent: string, amount: number) {
  const channels = [1, 3, 5].map(start => {
    const from = parseInt(base.slice(start, start + 2), 16);
    const to = parseInt(accent.slice(start, start + 2), 16);
    return Math.round(from + (to - from) * amount).toString(16).padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

function luminance(hex: string) {
  const channels = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

export function contrastInk(hex: string) {
  const value = luminance(hex) + 0.05;
  return value / 0.0556 > 1.05 / value ? '#111111' : '#FFFFFF';
}

export function lightHabitIconInk(color: string, chip: string) {
  const background = luminance(chip);
  for (const darken of [0.2, 0.3, 0.4, 0.5, 0.6]) {
    const ink = mixHexColors(color, '#000000', darken);
    if ((background + 0.05) / (luminance(ink) + 0.05) >= 4.5) return ink;
  }
  return contrastInk(chip);
}

export function sharePresentation(habit: Habit, today: Date, appearance: ShareAppearance) {
  const light = appearance.theme === 'light';
  return {
    title: habit.name,
    description: appearance.showDescription && habit.description ? habit.description : undefined,
    completion: appearance.showCompletion ? habit.checkIns.includes(dateKey(today)) : undefined,
    streak: appearance.showStreak ? streakDays(habit, today) : undefined,
    schedule: appearance.showStreak ? repeatLabel(habit.repeatDays) : undefined,
    cardBackground: light ? '#FFFFFF' : '#15151A',
    text: light ? '#15151A' : '#F4F3F6', muted: light ? '#6E6C76' : '#A5A1AE',
    accent: appearance.color, accentInk: contrastInk(appearance.color),
  };
}
