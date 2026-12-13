import { type WallpaperMilestone } from './habit-rewards';

export const WALLPAPER_EXPORT_SIZE = { width: 1179, height: 2556 } as const;
export const WALLPAPER_ASPECT_RATIO = WALLPAPER_EXPORT_SIZE.width / WALLPAPER_EXPORT_SIZE.height;

export const WALLPAPER_LANDSCAPES: Record<WallpaperMilestone, { background: string; footer: string }> = {
  7: { background: '#291B37', footer: 'EVERY BEGINNING COUNTS' },
  10: { background: '#101C35', footer: 'MAKE ROOM FOR POSSIBILITY' },
  21: { background: '#101F1E', footer: 'ROOTED IN SHOWING UP' },
  30: { background: '#291A2B', footer: 'BUILT ONE DAY AT A TIME' },
  45: { background: '#101D37', footer: 'STEADY BECOMES STRONG' },
  60: { background: '#11122B', footer: 'KEEP YOUR MOMENTUM' },
  75: { background: '#31151C', footer: 'KEEP CLIMBING' },
  90: { background: '#002622', footer: 'THE SUMMIT IS YOURS' },
};

export const ANIMAL_PATCHES = [
  { animal: 'wolf', name: 'Wolf', virtue: 'Focus', accent: '#D46B69' },
  { animal: 'eagle', name: 'Eagle', virtue: 'Drive', accent: '#73DAE2' },
  { animal: 'ram', name: 'Ram', virtue: 'Endurance', accent: '#B8C080' },
  { animal: 'owl', name: 'Owl', virtue: 'Grit', accent: '#E9C280' },
  { animal: 'panther', name: 'Panther', virtue: 'Resolve', accent: '#B18AD9' },
  { animal: 'lion', name: 'Lion', virtue: 'Courage', accent: '#E9C480' },
] as const;
export type PatchAnimal = (typeof ANIMAL_PATCHES)[number]['animal'];

export function badgeDesignForCycle(cycle: number) {
  const index = Math.max(0, Math.min(ANIMAL_PATCHES.length - 1, Math.floor(cycle) - 1));
  return { ...ANIMAL_PATCHES[index], days: (index + 1) * 90 };
}
