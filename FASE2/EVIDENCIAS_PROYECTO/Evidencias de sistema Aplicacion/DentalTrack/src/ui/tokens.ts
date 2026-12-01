// Fuente única TS. global.css replica la capa semántica; tokens.test.ts verifica paridad y contraste.
// Especificación: docs/diseno/DESIGN.md §10.2 (Sistema «Porcelana» v1.0).
export const primitive = {
  slate: { 0: '#FFFFFF', 25: '#F2F5F6', 50: '#EDF0F2', 100: '#E8EDF0', 200: '#D3DBE0', 300: '#B4C0C7',
           400: '#7F8C95', 500: '#6B7880', 600: '#5E6B74', 700: '#46535C', 900: '#141B20' },
  pine: { 50: '#E2F1EE', 600: '#0D6B63', 700: '#0A5A54' },
  crimson: { 50: '#FBE8EC', 600: '#B3243F', 700: '#9E1F37', 800: '#8F1C33' },
  amber: { 50: '#FDF1DA', 600: '#B26A00', 800: '#7A4B00' },
  cobalt: { 50: '#E7EEFC', 600: '#2E63D6', 800: '#1D4FB0' },
  vermilion: { 50: '#FDE9DF', 600: '#C2410C', 800: '#9A3412' },
  violet: { 50: '#EFEAFB', 600: '#6A47C2', 800: '#4F329A' },
  gum: { 200: '#F3B5BB', 300: '#E8949C', 400: '#E7848E', 600: '#C95F6E' },
} as const;

const p = primitive;
export const color = {
  canvas: p.slate[25], raised: p.slate[0], sunken: p.slate[100], scrim: '#141B2066',
  ink: p.slate[900], inkSecondary: p.slate[700], inkMuted: p.slate[600], inkPlaceholder: p.slate[500],
  inkInverse: p.slate[0], line: p.slate[200], lineStrong: p.slate[400], focus: p.pine[600],
  brand: p.pine[600], brandPressed: p.pine[700], brandInk: p.pine[700], brandSoft: p.pine[50],
  danger: p.crimson[600], dangerPressed: p.crimson[800], dangerInk: p.crimson[700], dangerSoft: p.crimson[50],
} as const;

/** Estados clínicos: claves = ToothStatus del dominio. `healthy` no tiene marca a propósito. */
export const clinical = {
  healthy: null,
  observation: { mark: p.amber[600], ink: p.amber[800], soft: p.amber[50], glyph: 'ring', label: 'Observación' },
  in_treatment: { mark: p.cobalt[600], ink: p.cobalt[800], soft: p.cobalt[50], glyph: 'half-disc', label: 'Tratamiento activo' },
  urgent: { mark: p.vermilion[600], ink: p.vermilion[800], soft: p.vermilion[50], glyph: 'triangle', label: 'Prioridad' },
  missing: { mark: p.slate[700], ink: p.slate[700], soft: p.slate[50], glyph: 'ghost', label: 'Ausente' },
} as const;
export const budget = { mark: p.violet[600], ink: p.violet[800], soft: p.violet[50], glyph: 'tag', label: 'Presupuestada' } as const;

/** Solo AnatomicalOdontogram. No exponer como utilidades. */
export const anatomy = {
  gingiva: p.gum[400], gingivaLight: p.gum[200], palate: p.gum[600], rugae: p.gum[300],
  enamel: p.slate[0], enamelShade: p.slate[200], fissure: p.slate[300], halo: p.slate[0],
} as const;

export const font = { regular: 'Inter_400Regular', medium: 'Inter_500Medium', semibold: 'Inter_600SemiBold' } as const;
export const type = {
  display:  { fontFamily: font.semibold, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  title:    { fontFamily: font.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.2 },
  headline: { fontFamily: font.semibold, fontSize: 17, lineHeight: 24 },
  body:     { fontFamily: font.regular,  fontSize: 16, lineHeight: 24 },
  callout:  { fontFamily: font.regular,  fontSize: 15, lineHeight: 22 },
  label:    { fontFamily: font.medium,   fontSize: 15, lineHeight: 20 },
  footnote: { fontFamily: font.regular,  fontSize: 13, lineHeight: 18 },
  caption:  { fontFamily: font.medium,   fontSize: 12, lineHeight: 16 },
} as const;

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const;
export const layout = { gutter: 20, section: 24, item: 12, maxContent: 560, maxForm: 480, maxMap: 520 } as const;
export const size = { touch: 48, control: 48, controlLarge: 52, row: 56, chip: 36, tabBar: 56, icon: 24, iconSmall: 20 } as const;
export const radius = { control: 12, container: 16, sheet: 24, pill: 9999 } as const;
export const elevation = {
  raised: '0 0 0 1px #D3DBE0, 0 1px 2px rgba(20,27,32,0.05)',
  overlay: '0 0 0 1px rgba(20,27,32,0.06), 0 12px 32px rgba(20,27,32,0.18)',
  dock: '0 -1px 0 #D3DBE0',
} as const;
export const motion = { fast: 120, base: 220, slow: 320, easing: [0.23, 1, 0.32, 1] as const,
  sheetSpring: { duration: 300, dampingRatio: 0.9 } } as const;

export type TypeVariant = keyof typeof type;
export type ClinicalStatus = keyof typeof clinical;
export type MarkedClinicalStatus = Exclude<ClinicalStatus, 'healthy'>;
export type GlyphShape = NonNullable<(typeof clinical)[MarkedClinicalStatus]>['glyph'] | typeof budget.glyph;
