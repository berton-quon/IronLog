export type ThemeId =
  | 'iron_blue'
  | 'crimson_gym'
  | 'emerald_pulse'
  | 'royal_violet'
  | 'amber_gold'
  | 'cyber_teal'
  | 'sunset_coral'
  | 'rose_quartz'
  | 'indigo_obsidian'
  | 'clean_light';

export interface ThemePalette {
  id: ThemeId;
  name: string;
  isLight: boolean;
  bg: string;
  card: string;
  cardAlt: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryDark: string;
  primaryText: string;
  primarySoftText: string;
  success: string;
  successText: string;
  successBg: string;
  danger: string;
  dangerBg: string;
}

export const THEMES: ThemePalette[] = [
  {
    id: 'iron_blue',
    name: 'Iron Blue',
    isLight: false,
    bg: '#0F1115',
    card: '#161920',
    cardAlt: '#12151C',
    border: '#262B36',
    text: '#F3F4F6',
    textSecondary: '#D1D5DB',
    textMuted: '#9CA3AF',
    primary: '#3B82F6',
    primaryDark: '#1D4ED8',
    primaryText: '#FFFFFF',
    primarySoftText: '#93C5FD',
    success: '#10B981',
    successText: '#062E22',
    successBg: '#064E3B',
    danger: '#F87171',
    dangerBg: '#261C1F',
  },
  {
    id: 'crimson_gym',
    name: 'Crimson Gym',
    isLight: false,
    bg: '#120C0E',
    card: '#1C1316',
    cardAlt: '#160F12',
    border: '#332026',
    text: '#F9FAFB',
    textSecondary: '#E5E7EB',
    textMuted: '#A8949A',
    primary: '#EF4444',
    primaryDark: '#B91C1C',
    primaryText: '#FFFFFF',
    primarySoftText: '#FCA5A5',
    success: '#F59E0B',
    successText: '#291A02',
    successBg: '#452A06',
    danger: '#FB7185',
    dangerBg: '#31141B',
  },
  {
    id: 'emerald_pulse',
    name: 'Emerald Pulse',
    isLight: false,
    bg: '#0A120F',
    card: '#111E19',
    cardAlt: '#0D1713',
    border: '#1E342C',
    text: '#F3F4F6',
    textSecondary: '#D1FAE5',
    textMuted: '#86A89B',
    primary: '#10B981',
    primaryDark: '#047857',
    primaryText: '#FFFFFF',
    primarySoftText: '#6EE7B7',
    success: '#34D399',
    successText: '#04261B',
    successBg: '#064E3B',
    danger: '#F87171',
    dangerBg: '#28181A',
  },
  {
    id: 'royal_violet',
    name: 'Royal Violet',
    isLight: false,
    bg: '#100C18',
    card: '#191326',
    cardAlt: '#140F1E',
    border: '#2D2242',
    text: '#F5F3FF',
    textSecondary: '#DDD6FE',
    textMuted: '#A398BD',
    primary: '#8B5CF6',
    primaryDark: '#6D28D9',
    primaryText: '#FFFFFF',
    primarySoftText: '#C4B5FD',
    success: '#10B981',
    successText: '#062E22',
    successBg: '#064E3B',
    danger: '#FB7185',
    dangerBg: '#2D1724',
  },
  {
    id: 'amber_gold',
    name: 'Amber Gold',
    isLight: false,
    bg: '#12100B',
    card: '#1C1811',
    cardAlt: '#16130D',
    border: '#332B1D',
    text: '#FEFCE8',
    textSecondary: '#E7E5E4',
    textMuted: '#A8A29E',
    primary: '#F59E0B',
    primaryDark: '#B45309',
    primaryText: '#1C1302',
    primarySoftText: '#FCD34D',
    success: '#10B981',
    successText: '#062E22',
    successBg: '#064E3B',
    danger: '#F87171',
    dangerBg: '#2C1B19',
  },
  {
    id: 'cyber_teal',
    name: 'Cyber Teal',
    isLight: false,
    bg: '#081216',
    card: '#0F1E24',
    cardAlt: '#0B171C',
    border: '#1B333D',
    text: '#ECFEFF',
    textSecondary: '#CFFAFE',
    textMuted: '#82A3AD',
    primary: '#06B6D4',
    primaryDark: '#0E7490',
    primaryText: '#FFFFFF',
    primarySoftText: '#67E8F9',
    success: '#2DD4BF',
    successText: '#042622',
    successBg: '#134E4A',
    danger: '#FB7185',
    dangerBg: '#2A1820',
  },
  {
    id: 'sunset_coral',
    name: 'Sunset Coral',
    isLight: false,
    bg: '#140E0C',
    card: '#211613',
    cardAlt: '#1A110F',
    border: '#38241F',
    text: '#FFF7ED',
    textSecondary: '#FED7AA',
    textMuted: '#B0968D',
    primary: '#F97316',
    primaryDark: '#C2410C',
    primaryText: '#FFFFFF',
    primarySoftText: '#FDBA74',
    success: '#10B981',
    successText: '#062E22',
    successBg: '#064E3B',
    danger: '#F87171',
    dangerBg: '#30191A',
  },
  {
    id: 'rose_quartz',
    name: 'Rose Quartz',
    isLight: false,
    bg: '#140C12',
    card: '#20131D',
    cardAlt: '#190F17',
    border: '#382133',
    text: '#FDF2F8',
    textSecondary: '#FBCFE8',
    textMuted: '#B08EA6',
    primary: '#EC4899',
    primaryDark: '#BE185D',
    primaryText: '#FFFFFF',
    primarySoftText: '#F9A8D4',
    success: '#10B981',
    successText: '#062E22',
    successBg: '#064E3B',
    danger: '#FB7185',
    dangerBg: '#321521',
  },
  {
    id: 'indigo_obsidian',
    name: 'Obsidian Indigo',
    isLight: false,
    bg: '#09090B',
    card: '#141418',
    cardAlt: '#101014',
    border: '#27272A',
    text: '#FAFAFA',
    textSecondary: '#D4D4D8',
    textMuted: '#A1A1AA',
    primary: '#6366F1',
    primaryDark: '#4338CA',
    primaryText: '#FFFFFF',
    primarySoftText: '#A5B4FC',
    success: '#10B981',
    successText: '#062E22',
    successBg: '#064E3B',
    danger: '#F87171',
    dangerBg: '#27171A',
  },
  {
    id: 'clean_light',
    name: 'Clean Light',
    isLight: true,
    bg: '#F3F4F6',
    card: '#FFFFFF',
    cardAlt: '#F9FAFB',
    border: '#D1D5DB',
    text: '#111827',
    textSecondary: '#374151',
    textMuted: '#6B7280',
    primary: '#2563EB',
    primaryDark: '#1D4ED8',
    primaryText: '#FFFFFF',
    primarySoftText: '#1D4ED8',
    success: '#059669',
    successText: '#FFFFFF',
    successBg: '#D1FAE5',
    danger: '#DC2626',
    dangerBg: '#FEE2E2',
  },
];

export function getThemeById(id?: string): ThemePalette {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
