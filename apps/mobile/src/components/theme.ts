// Design tokens: every colour, size and text style lives here. Screens must not hard-code them.

export interface ThemeColors {
  background: string; // page background
  surface: string; // cards and inputs
  text: string; // main text
  muted: string; // helper text
  border: string; // thin outlines
  primary: string; // main buttons and links (logo blue)
  solidGreen: string; // solid green card (professional role)
  solidText: string; // white-ish text on solid cards
  primaryText: string; // text on a primary button
  accent: string; // success and highlights (logo green)
  accentText: string; // green text that is readable on the background
  secondary: string; // deep teal (logo)
  danger: string; // errors and destructive buttons
  dangerSoft: string; // soft red tile behind a destructive row's icon
  warning: string; // warnings
  purple: string; // calendar and secondary feature highlights
  yellow: string; // rating and achievement highlights
  unselectedSurface: string; // neutral surface for an inactive choice
  chip: string; // unselected chips
  blueSoft: string; // soft blue card background
  greenSoft: string; // soft green card background
  shadow: string; // shadow colour
  disabledFace: string; // face of a button that cannot be pressed yet
  disabledText: string; // label on a disabled button
}

// Light palette, taken from the MeraCEO logo.
const light: ThemeColors = {
  background: '#F6F8FB',
  surface: '#FFFFFF',
  text: '#172235',
  muted: '#5B6678',
  border: '#E1E6EE',
  primary: '#155EEF',
  solidGreen: '#087A68',
  solidText: '#FFFFFF',
  primaryText: '#FFFFFF',
  accent: '#008A70',
  accentText: '#08715E',
  secondary: '#176B86',
  danger: '#C53542',
  dangerSoft: '#FCEEEF',
  warning: '#96520A',
  purple: '#7448B8',
  yellow: '#B77900',
  unselectedSurface: '#F0F2F5',
  chip: '#EEF2F7',
  blueSoft: '#EDF3FF',
  greenSoft: '#EAF5F1',
  shadow: '#182230',
  disabledFace: '#D5DAE2',
  disabledText: '#586477',
};

// Dark palette: soft slate, never pure black.
const dark: ThemeColors = {
  background: '#141C26',
  surface: '#1D2936',
  text: '#EEF2F7',
  muted: '#AAB5C2',
  border: '#354252',
  primary: '#83AAFF',
  solidGreen: '#087A68',
  solidText: '#FFFFFF',
  primaryText: '#0F1A2B',
  accent: '#5CC7A6',
  accentText: '#65D0AF',
  secondary: '#77BCD0',
  danger: '#FF969A',
  dangerSoft: '#3B2730',
  warning: '#F1BC74',
  purple: '#C2A0FF',
  yellow: '#FFD166',
  unselectedSurface: '#2A3644',
  chip: '#263647',
  blueSoft: '#253A5A',
  greenSoft: '#233F39',
  shadow: '#0E131A',
  disabledFace: '#3B4654',
  disabledText: '#A1ABB8',
};

export const palette: Record<'light' | 'dark', ThemeColors> = { light, dark };

// Spacing scale for padding and gaps.
// DM Sans faces, loaded once in app/_layout.tsx. Use these names instead of fontWeight.
export const fontFamily = {
  regular: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  semibold: 'DMSans_600SemiBold',
  bold: 'DMSans_700Bold',
  extrabold: 'DMSans_800ExtraBold',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

// Corner radius scale: modest corners for a calm, professional look. Pill is for chips and tags.
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

// Text styles: display for hero text, title for screen headings, heading for cards, body for reading, caption for helper text.
export const type = {
  display: { fontSize: 26, fontFamily: fontFamily.extrabold, lineHeight: 34 },
  title: { fontSize: 18, fontFamily: fontFamily.semibold, lineHeight: 24 },
  heading: { fontSize: 15, fontFamily: fontFamily.semibold, lineHeight: 21 },
  body: { fontSize: 14, fontFamily: fontFamily.regular, lineHeight: 21 },
  footnote: { fontSize: 12, fontFamily: fontFamily.medium, lineHeight: 16 },
  caption: { fontSize: 12, fontFamily: fontFamily.medium, lineHeight: 17 },
} as const;

// Soft drop shadow used on cards and main buttons.
export const shadow = {
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.12,
  shadowRadius: 14,
  elevation: 4,
} as const;
