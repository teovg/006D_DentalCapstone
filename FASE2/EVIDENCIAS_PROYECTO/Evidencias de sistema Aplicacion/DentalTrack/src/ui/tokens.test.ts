import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { anatomy, budget, clinical, color, font, primitive, radius } from './tokens';

const css = readFileSync(join(__dirname, '..', '..', 'global.css'), 'utf8');

function themeBlock(source: string): string {
  const match = /@theme\s*\{([\s\S]*?)\n\}/.exec(source);
  if (!match?.[1]) throw new Error('global.css no contiene un bloque @theme');
  return match[1];
}

function cssVariables(block: string): Map<string, string> {
  const vars = new Map<string, string>();
  for (const [, name, value] of block.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) {
    if (name && value) vars.set(name, value.trim().replace(/^'|'$/g, ''));
  }
  return vars;
}

const kebab = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Mapa esperado CSS ↔ TS para toda la capa semántica que genera utilidades. */
function expectedCss(): Map<string, string> {
  const expected = new Map<string, string>();
  for (const [key, value] of Object.entries(color)) expected.set(`color-${kebab(key)}`, value);
  const clinicalCss = { observation: 'observation', in_treatment: 'treatment', urgent: 'priority', missing: 'missing' } as const;
  for (const [status, cssName] of Object.entries(clinicalCss)) {
    const token = clinical[status as keyof typeof clinicalCss];
    expected.set(`color-clinical-${cssName}`, token.mark);
    if (status !== 'missing') expected.set(`color-clinical-${cssName}-ink`, token.ink);
    expected.set(`color-clinical-${cssName}-soft`, token.soft);
  }
  expected.set('color-budget', budget.mark);
  expected.set('color-budget-ink', budget.ink);
  expected.set('color-budget-soft', budget.soft);
  for (const key of ['control', 'container', 'sheet'] as const) expected.set(`radius-${key}`, `${radius[key]}px`);
  for (const [key, value] of Object.entries(font)) expected.set(`font-${key}`, value);
  expected.set('spacing', '4px');
  return expected;
}

describe('paridad global.css ↔ tokens.ts', () => {
  const actual = cssVariables(themeBlock(css));
  const expected = expectedCss();

  it('cada token TS existe en @theme con el mismo valor', () => {
    for (const [name, value] of expected) {
      expect(actual.get(name)?.toUpperCase(), `--${name}`).toBe(value.toUpperCase());
    }
  });

  it('@theme no declara variables sin equivalente en tokens.ts', () => {
    expect([...actual.keys()].filter((name) => !expected.has(name))).toEqual([]);
  });

  it('los literales de la capa base salen de tokens.ts', () => {
    const base = /@layer base\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    const known = new Set<string>(Object.values(color).map((v) => v.toUpperCase()));
    const hexes = base.match(/#[0-9a-f]{6,8}\b/gi) ?? [];
    expect(hexes.length).toBeGreaterThan(0);
    for (const hex of hexes) expect(known.has(hex.toUpperCase()), hex).toBe(true);
  });

  it('los semánticos solo referencian primitivos (salvo el scrim con alfa)', () => {
    const primitives = new Set<string>(Object.values(primitive).flatMap((ramp) => Object.values(ramp)));
    for (const [key, value] of Object.entries({ ...color, ...anatomy })) {
      if (key === 'scrim') continue;
      expect(primitives.has(value), key).toBe(true);
    }
  });
});

// WCAG 2.x: luminancia relativa sRGB y razón (L1 + 0.05) / (L2 + 0.05).
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r = 0, g = 0, b = 0] = channels.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = 4.5;
const GRAPHIC = 3;
const { observation, in_treatment: treatment, urgent, missing } = clinical;

/** Pares de DESIGN.md §2.2 con la razón documentada (redondeada a 2 decimales). */
const pairs: [name: string, fg: string, bg: string, documented: number, min: number][] = [
  ['ink / raised', color.ink, color.raised, 17.39, TEXT],
  ['ink / canvas', color.ink, color.canvas, 15.88, TEXT],
  ['ink-secondary / raised', color.inkSecondary, color.raised, 7.92, TEXT],
  ['ink-secondary / canvas', color.inkSecondary, color.canvas, 7.23, TEXT],
  ['ink-muted / raised', color.inkMuted, color.raised, 5.48, TEXT],
  ['ink-muted / canvas', color.inkMuted, color.canvas, 5.0, TEXT],
  ['ink-muted / sunken', color.inkMuted, color.sunken, 4.65, TEXT],
  ['ink-placeholder / raised', color.inkPlaceholder, color.raised, 4.54, TEXT],
  ['ink-inverse / brand', color.inkInverse, color.brand, 6.36, TEXT],
  ['ink-inverse / brand-pressed', color.inkInverse, color.brandPressed, 8.07, TEXT],
  ['brand-ink / brand-soft', color.brandInk, color.brandSoft, 6.93, TEXT],
  ['brand-ink / raised', color.brandInk, color.raised, 8.07, TEXT],
  ['brand-ink / canvas', color.brandInk, color.canvas, 7.36, TEXT],
  ['ink-inverse / danger', color.inkInverse, color.danger, 6.48, TEXT],
  ['danger-ink / raised', color.dangerInk, color.raised, 7.76, TEXT],
  ['danger-ink / danger-soft', color.dangerInk, color.dangerSoft, 6.6, TEXT],
  ['observation ink / soft', observation.ink, observation.soft, 6.62, TEXT],
  ['treatment ink / soft', treatment.ink, treatment.soft, 6.45, TEXT],
  ['priority ink / soft', urgent.ink, urgent.soft, 6.23, TEXT],
  ['missing ink / soft', missing.ink, missing.soft, 6.92, TEXT],
  ['budget ink / soft', budget.ink, budget.soft, 7.91, TEXT],
  ['observation mark / enamel', observation.mark, anatomy.enamel, 4.24, GRAPHIC],
  ['treatment mark / enamel', treatment.mark, anatomy.enamel, 5.42, GRAPHIC],
  ['priority mark / enamel', urgent.mark, anatomy.enamel, 5.18, GRAPHIC],
  ['budget mark / enamel', budget.mark, anatomy.enamel, 6.38, GRAPHIC],
  ['line-strong / raised', color.lineStrong, color.raised, 3.45, GRAPHIC],
  ['line-strong / canvas', color.lineStrong, color.canvas, 3.15, GRAPHIC],
  ['focus / canvas', color.focus, color.canvas, 5.81, GRAPHIC],
  ['ink / anatomy-gingiva (selección)', color.ink, anatomy.gingiva, 6.7, GRAPHIC],
  ['missing mark / anatomy-gingiva (fantasma)', missing.mark, anatomy.gingiva, 3.05, GRAPHIC],
];

describe('contraste WCAG 2.x (DESIGN.md §2.2)', () => {
  it.each(pairs)('%s cumple su umbral y coincide con lo documentado', (_name, fg, bg, documented, min) => {
    const ratio = contrast(fg, bg);
    expect(ratio).toBeGreaterThanOrEqual(min);
    expect(Math.abs(ratio - documented)).toBeLessThan(0.006);
  });

  it('las prohibiciones documentadas siguen justificadas', () => {
    // Marcas sobre encía sin halo (§12.4): no alcanzan 3:1, por eso exigen halo blanco.
    for (const mark of [observation.mark, treatment.mark, urgent.mark, budget.mark]) {
      expect(contrast(mark, anatomy.gingiva)).toBeLessThan(GRAPHIC);
    }
    // Texto sobre el paladar (§12.2): no alcanza 4.5:1, los números van fuera de la arcada.
    expect(contrast(color.ink, anatomy.palate)).toBeLessThan(TEXT);
  });
});
