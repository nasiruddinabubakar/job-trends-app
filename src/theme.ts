import { useColorScheme } from 'react-native';

const light = {
  bg: '#f9f9f7',
  surface: '#fcfcfb',
  surfaceAlt: '#f0efec',
  text: '#0b0b0b',
  textSecondary: '#52514e',
  muted: '#898781',
  border: 'rgba(11,11,11,0.10)',
  grid: '#e1e0d9',
  axis: '#c3c2b7',
  accent: '#2a78d6',
  accentText: '#ffffff',
  accentSoft: '#cde2fb',
  up: '#006300',
  down: '#d03b3b',
  warning: '#8a5a00',
  warningSoft: '#fdf0d5',
  // Validated categorical order (dataviz reference palette). Fixed order, never cycled.
  series: ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#4a3aa7', '#e34948'],
};

export type Colors = typeof light;

const dark: Colors = {
  bg: '#0d0d0d',
  surface: '#1a1a19',
  surfaceAlt: '#262624',
  text: '#ffffff',
  textSecondary: '#c3c2b7',
  muted: '#898781',
  border: 'rgba(255,255,255,0.10)',
  grid: '#2c2c2a',
  axis: '#383835',
  accent: '#3987e5',
  accentText: '#ffffff',
  accentSoft: '#184f95',
  up: '#0ca30c',
  down: '#e66767',
  warning: '#fab219',
  warningSoft: '#3a2e12',
  series: ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#008300', '#9085e9', '#e66767'],
};

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export const radius = { sm: 6, md: 10, lg: 14, pill: 999 };
