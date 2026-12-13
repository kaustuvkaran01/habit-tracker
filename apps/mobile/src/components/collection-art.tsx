import { useTranslation } from '../i18n/context';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { G, Text as SvgText } from 'react-native-svg';
import { hasQuoteWallpaper, type QuoteWallpaperMilestone, type WallpaperEdition, type WallpaperMilestone } from '../data/habit-rewards';
export type { WallpaperEdition } from '../data/habit-rewards';
import { WALLPAPER_ASPECT_RATIO, WALLPAPER_LANDSCAPES } from '../data/collection-design';

export const WALLPAPER_TITLES: Record<WallpaperMilestone, string> = {
  7: 'First Spark', 10: 'Dream Bigger', 21: 'Mind Over Matter', 30: 'Built by Discipline',
  45: 'Show Up', 60: 'Momentum', 75: 'Ridgeline', 90: 'The Summit',
};
const LANDSCAPE_SOURCES: Record<WallpaperMilestone, number> = {
  7: require('../../assets/wallpapers/day-07-first-spark.jpg'),
  10: require('../../assets/wallpapers/day-10-dream-bigger.jpg'),
  21: require('../../assets/wallpapers/day-21-mind-over-matter.jpg'),
  30: require('../../assets/wallpapers/day-30-built-by-discipline.jpg'),
  45: require('../../assets/wallpapers/day-45-show-up.jpg'),
  60: require('../../assets/wallpapers/day-60-momentum.jpg'),
  75: require('../../assets/wallpapers/day-75-ridgeline.jpg'),
  90: require('../../assets/wallpapers/day-90-summit.jpg'),
};
type Photo = { source: number; background: string; headline?: string };
const QUOTE_PHOTOS: Record<QuoteWallpaperMilestone, Photo> = {
  7: { source: require('../../assets/wallpapers/winning.jpg'), background: '#E5E5DF' },
  10: { source: require('../../assets/wallpapers/dream-big.jpg'), background: '#080808' },
  21: { source: require('../../assets/wallpapers/psychological.jpg'), background: '#050505' },
  30: { source: require('../../assets/wallpapers/discipline.jpg'), background: '#EEEAE7' },
  45: { source: require('../../assets/wallpapers/consistency.jpg'), background: '#080808' },
  60: { source: LANDSCAPE_SOURCES[60], background: WALLPAPER_LANDSCAPES[60].background, headline: 'Keep showing up.' },
  90: { source: LANDSCAPE_SOURCES[90], background: WALLPAPER_LANDSCAPES[90].background, headline: 'You earned this view.' },
};
const wallpaperSerif = Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' });

// Reserve the text area when translated labels are longer than their English source.
function artFontSize(text: string, size: number, width: number, spacing: number) {
  return Math.min(size, Math.max(5, (width - spacing * Math.max(0, text.length - 1)) / Math.max(1, text.length * 0.62)));
}
const VIEW_HEIGHT = 360 / WALLPAPER_ASPECT_RATIO;

type WallpaperProps = {
  days: WallpaperMilestone; width: number; edition?: WallpaperEdition; onReady?: () => void; onError?: () => void;
};

function QuoteWallpaper({ photo, width, onReady, onError, label, caption, headline }: Pick<WallpaperProps, 'width' | 'onReady' | 'onError'> & {
  photo: Photo; label: string; caption: string; headline?: string;
}) {
  const height = width / WALLPAPER_ASPECT_RATIO;
  return <View style={{ width, height, overflow: 'hidden', backgroundColor: photo.background }}>
    <Image source={photo.source} resizeMode="contain" style={{ width, height }}
      onLoad={onReady} onError={onError} accessibilityLabel={label} />
    {headline && <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', top: height * 0.25, left: width * 0.11, right: width * 0.11, gap: width * 0.025 }}>
      <Text allowFontScaling={false} numberOfLines={1} style={{ fontSize: width * 0.034, letterSpacing: width * 0.007, fontWeight: '700', color: '#F7EEDC' }}>{caption}</Text>
      <Text allowFontScaling={false} adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={3}
        style={{ fontFamily: wallpaperSerif, fontSize: width * 0.12, color: '#FFF7EA', fontWeight: 'bold' }}>{headline}</Text>
    </View>}
  </View>;
}

export function CollectionWallpaper({ days, width, edition = 'landscape', onReady, onError }: WallpaperProps) {
  const { t, locale } = useTranslation();
  const title = t(WALLPAPER_TITLES[days]);
  if (edition === 'quote' && hasQuoteWallpaper(days)) {
    const photo = QUOTE_PHOTOS[days];
    return <QuoteWallpaper photo={photo} width={width} onReady={onReady} onError={onError}
      label={t('{value0}-day quote wallpaper: {value1}', { value0: days, value1: photo.headline ? t(photo.headline) : title })}
      caption={t('{count} days', { count: days }).toLocaleUpperCase(locale)} headline={photo.headline ? t(photo.headline) : undefined} />;
  }
  const { background, footer } = WALLPAPER_LANDSCAPES[days];
  const height = width / WALLPAPER_ASPECT_RATIO;
  return <View style={{ width, height, overflow: 'hidden', backgroundColor: background }}>
    <Image source={LANDSCAPE_SOURCES[days]} resizeMode="cover" resizeMethod={width < 110 ? 'resize' : 'scale'} style={{ width, height }}
      accessibilityLabel={t('{value0}-day reward', { value0: days }) + ' · ' + title} onLoad={onReady} onError={onError} />
    <Svg width="100%" height="100%" viewBox={`0 0 360 ${VIEW_HEIGHT}`} pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
      <G fill="#F8EEDD" textAnchor="middle" fontFamily="System">
        <SvgText x="180" y="240" fontSize={artFontSize(t("ONE DAY AT A TIME"), 10, 304, 2)} letterSpacing="2">{t("ONE DAY AT A TIME")}</SvgText>
        <SvgText x="180" y="323" fontSize="70" fontWeight="800">{days}</SvgText>
        <SvgText x="180" y="352" fontSize={artFontSize(t("DAYS OF SHOWING UP"), 11, 304, 2)} letterSpacing="2">{t("DAYS OF SHOWING UP")}</SvgText>
        <SvgText x="180" y={VIEW_HEIGHT - 42} fontSize={artFontSize(t(footer), 9, 304, 1.5)} letterSpacing="1.5">{t(footer)}</SvgText>
      </G>
    </Svg>
  </View>;
}
