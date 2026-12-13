import { memo, useId } from 'react';
import Svg, { ClipPath, Defs, FeColorMatrix, Filter, G, Image, Path } from 'react-native-svg';
import { BADGE_ART_SIZE, BADGE_SHAPES, PATCH_SHEET } from '../data/badge-shapes';
import { badgeDesignForCycle, type PatchAnimal } from '../data/collection-design';

const PATCH_SHEETS: Record<PatchAnimal, { earned: number; locked: number }> = {
  wolf: { earned: require('../../assets/patches/patch_1_90_days_achieved.jpeg'), locked: require('../../assets/patches/patch_1_90_days_cycle_i.jpeg') },
  eagle: { earned: require('../../assets/patches/patch_2_180_days_achieved.jpeg'), locked: require('../../assets/patches/patch_2_180_days_cycle_ii.jpeg') },
  ram: { earned: require('../../assets/patches/patch_3_270_days_achieved.jpeg'), locked: require('../../assets/patches/patch_3_270_days_cycle_iii.jpeg') },
  owl: { earned: require('../../assets/patches/patch_4_360_days_achieved.jpeg'), locked: require('../../assets/patches/patch_4_360_days_cycle_iv.jpeg') },
  panther: { earned: require('../../assets/patches/patch_5_450_days_achieved.jpeg'), locked: require('../../assets/patches/patch_5_450_days_cycle_v.jpeg') },
  lion: { earned: require('../../assets/patches/patch_6_540_days_achieved.jpeg'), locked: require('../../assets/patches/patch_6_540_days_cycle_vi.jpeg') },
};

export const BADGE_VIEW_BOX = `0 0 ${BADGE_ART_SIZE} ${BADGE_ART_SIZE}`;
export function badgeFrontSource(cycle: number) {
  return PATCH_SHEETS[badgeDesignForCycle(cycle).animal].earned;
}

export const ChampionBadgeFace = memo(function ChampionBadgeFace({ cycle, earned, side }: {
  cycle: number; earned: boolean; side: 'front' | 'back';
}) {
  const id = `badge-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const design = badgeDesignForCycle(cycle);
  const shape = BADGE_SHAPES[design.animal];
  const grayFront = !earned && side === 'front';
  const backdrop = earned ? '#25282C' : '#313338';
  const sheet = PATCH_SHEETS[design.animal];
  const imageWidth = PATCH_SHEET.width * PATCH_SHEET.scale;
  const imageHeight = PATCH_SHEET.height * PATCH_SHEET.scale;

  return <G>
    <Defs>
      <ClipPath id={id}><Path d={shape[side]} /></ClipPath>
      {grayFront && <Filter id={`${id}-mono`} filterUnits="userSpaceOnUse" x={0} y={0}
        width={BADGE_ART_SIZE} height={BADGE_ART_SIZE}>
        <FeColorMatrix type="saturate" values="0" />
      </Filter>}
    </Defs>
    <Path d={shape[side]} fill={backdrop} />
    <G filter={grayFront ? `url(#${id}-mono)` : undefined}>
      <Image href={side === 'front' || earned ? sheet.earned : sheet.locked} clipPath={`url(#${id})`}
        x={(BADGE_ART_SIZE - imageWidth * (side === 'front' ? 0.5 : 1.5)) / 2}
        y={(BADGE_ART_SIZE - imageHeight) / 2} width={imageWidth} height={imageHeight} preserveAspectRatio="none" />
    </G>
  </G>;
});

export const ChampionBadgeArt = memo(function ChampionBadgeArt({ cycle, size = 240, earned = true }: {
  cycle: number; size?: number; earned?: boolean;
}) {
  return <Svg width={size} height={size} viewBox={BADGE_VIEW_BOX} accessible={false}>
    <ChampionBadgeFace cycle={cycle} earned={earned} side="front" />
  </Svg>;
});
