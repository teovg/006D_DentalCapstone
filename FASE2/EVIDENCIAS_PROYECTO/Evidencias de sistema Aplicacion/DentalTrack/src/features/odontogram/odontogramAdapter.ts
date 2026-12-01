import type { ToothConditionGroup } from 'react-native-odontogram';

import { permanentTeeth } from '../../domain/teeth/catalog';
import type {
  DentalArch,
  DentalSide,
  PatientTooth,
  ToothIdentity,
  ToothStatus,
} from '../../domain/teeth/types';
import { anatomy, clinical, size } from '../../ui/tokens';

export type QuadrantNumber = 1 | 2 | 3 | 4;
export type OdontogramNotation = 'fdi' | 'universal';

/**
 * ViewBox nativo de `react-native-odontogram@0.1.0` con `layout="circle"` y `showHalf="full"`.
 * NUNCA usar `showHalf="lower"` porque la librería reindexa los cuadrantes visibles a `teeth-1*`/`teeth-2*`.
 */
export const ODONTOGRAM_VIEWBOX = {
  width: 409,
  height: 694,
} as const;

/**
 * Margen exterior sobre `canvas` para los números de pieza (nunca sobre el paladar ni encía).
 */
export const STAGE_PADDING = {
  x: 38,
  y: 30,
} as const;

export const STAGE_VIEWBOX = {
  minX: -STAGE_PADDING.x,
  minY: -STAGE_PADDING.y,
  width: ODONTOGRAM_VIEWBOX.width + STAGE_PADDING.x * 2,
  height: ODONTOGRAM_VIEWBOX.height + STAGE_PADDING.y * 2,
  maxX: ODONTOGRAM_VIEWBOX.width + STAGE_PADDING.x,
  maxY: ODONTOGRAM_VIEWBOX.height + STAGE_PADDING.y,
} as const;

export const MIN_QUADRANT_ZOOM_SCALE = 1.87;
export const TARGET_QUADRANT_ZOOM_SCALE = 2.02;
export const MIN_DIRECT_TOUCH_DP = size.touch;
export const MIN_DIRECT_FINE_DP = 32;

export interface QuadrantMeta {
  readonly quadrant: QuadrantNumber;
  readonly arch: DentalArch;
  readonly side: DentalSide;
  readonly shortLabel: string;
  readonly label: string;
  /** Lado visual en pantalla mirando al paciente de frente. */
  readonly visualSide: 'left' | 'right';
  readonly visualArch: 'upper' | 'lower';
  /**
   * Prefijo real en `react-native-odontogram@0.1.0` (`layout="circle"`, `showHalf="full"`).
   * Compensa el bug #1 de la librería: `third` (inferior izquierdo visual = derecho del paciente = FDI 4*)
   * usa `teeth-3*`, y `fourth` (inferior derecho visual = izquierdo del paciente = FDI 3*) usa `teeth-4*`.
   */
  readonly libPrefix: 'teeth-1' | 'teeth-2' | 'teeth-3' | 'teeth-4';
  readonly bounds: {
    readonly minX: number;
    readonly maxX: number;
    readonly minY: number;
    readonly maxY: number;
  };
}

export const QUADRANT_META: Readonly<Record<QuadrantNumber, QuadrantMeta>> = {
  1: {
    quadrant: 1,
    arch: 'maxillary',
    side: 'right',
    shortLabel: 'Sup. der',
    label: 'Cuadrante superior derecho',
    visualSide: 'left',
    visualArch: 'upper',
    libPrefix: 'teeth-1',
    bounds: { minX: -34, maxX: 206, minY: -28, maxY: 326 },
  },
  2: {
    quadrant: 2,
    arch: 'maxillary',
    side: 'left',
    shortLabel: 'Sup. izq',
    label: 'Cuadrante superior izquierdo',
    visualSide: 'right',
    visualArch: 'upper',
    libPrefix: 'teeth-2',
    bounds: { minX: 203, maxX: 443, minY: -28, maxY: 326 },
  },
  3: {
    quadrant: 3,
    arch: 'mandibular',
    side: 'left',
    shortLabel: 'Inf. izq',
    label: 'Cuadrante inferior izquierdo',
    visualSide: 'right',
    visualArch: 'lower',
    libPrefix: 'teeth-4',
    bounds: { minX: 203, maxX: 443, minY: 368, maxY: 722 },
  },
  4: {
    quadrant: 4,
    arch: 'mandibular',
    side: 'right',
    shortLabel: 'Inf. der',
    label: 'Cuadrante inferior derecho',
    visualSide: 'left',
    visualArch: 'lower',
    libPrefix: 'teeth-3',
    bounds: { minX: -34, maxX: 206, minY: 368, maxY: 722 },
  },
};

export const QUADRANT_ORDER: readonly QuadrantNumber[] = [1, 2, 3, 4];

/**
 * Geometría exacta del cuadrante base (Q1: superior derecho, `first`, sin transformación)
 * medida directamente desde `outlinePath` de `react-native-odontogram@0.1.0` en `viewBox="0 0 409 694"`.
 */
interface BaseCrownSpec {
  readonly position: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly cx: number;
  readonly cy: number;
  readonly width: number;
  readonly height: number;
  readonly vestibularX: number;
  readonly vestibularY: number;
  readonly lingualX: number;
  readonly lingualY: number;
  readonly labelX: number;
  readonly labelY: number;
}

const BASE_Q1_SPECS: readonly BaseCrownSpec[] = [
  {
    position: 1,
    minX: 154.1,
    maxX: 204.1,
    minY: 0.9,
    maxY: 61.0,
    cx: 179.1,
    cy: 30.9,
    width: 50.0,
    height: 60.1,
    vestibularX: 177.5,
    vestibularY: 5.5,
    lingualX: 181.5,
    lingualY: 56.5,
    labelX: 179.0,
    labelY: -12.0,
  },
  {
    position: 2,
    minX: 108.6,
    maxX: 155.5,
    minY: 5.6,
    maxY: 63.1,
    cx: 132.0,
    cy: 34.4,
    width: 46.9,
    height: 57.5,
    vestibularX: 124.5,
    vestibularY: 11.0,
    lingualX: 141.0,
    lingualY: 58.0,
    labelX: 122.0,
    labelY: -7.0,
  },
  {
    position: 3,
    minX: 71.0,
    maxX: 129.5,
    minY: 30.5,
    maxY: 81.8,
    cx: 100.2,
    cy: 56.2,
    width: 58.5,
    height: 51.3,
    vestibularX: 81.5,
    vestibularY: 36.5,
    lingualX: 119.5,
    lingualY: 74.0,
    labelX: 65.0,
    labelY: 20.0,
  },
  {
    position: 4,
    minX: 45.9,
    maxX: 111.6,
    minY: 63.0,
    maxY: 112.1,
    cx: 78.7,
    cy: 87.6,
    width: 65.7,
    height: 49.1,
    vestibularX: 53.0,
    vestibularY: 74.5,
    lingualX: 103.5,
    lingualY: 100.0,
    labelX: 31.0,
    labelY: 62.0,
  },
  {
    position: 5,
    minX: 28.9,
    maxX: 92.7,
    minY: 100.4,
    maxY: 141.6,
    cx: 60.8,
    cy: 121.0,
    width: 63.8,
    height: 41.2,
    vestibularX: 34.0,
    vestibularY: 114.0,
    lingualX: 87.5,
    lingualY: 128.0,
    labelX: 12.0,
    labelY: 108.0,
  },
  {
    position: 6,
    minX: 2.8,
    maxX: 80.5,
    minY: 137.2,
    maxY: 203.5,
    cx: 41.6,
    cy: 170.4,
    width: 77.7,
    height: 66.3,
    vestibularX: 11.0,
    vestibularY: 168.0,
    lingualX: 75.5,
    lingualY: 174.0,
    labelX: -16.0,
    labelY: 170.0,
  },
  {
    position: 7,
    minX: 0.0,
    maxX: 70.1,
    minY: 198.3,
    maxY: 263.1,
    cx: 35.0,
    cy: 230.7,
    width: 70.1,
    height: 64.8,
    vestibularX: 6.0,
    vestibularY: 230.0,
    lingualX: 65.5,
    lingualY: 232.0,
    labelX: -19.0,
    labelY: 231.0,
  },
  {
    position: 8,
    minX: 0.5,
    maxX: 64.1,
    minY: 262.7,
    maxY: 317.5,
    cx: 32.3,
    cy: 290.1,
    width: 63.6,
    height: 54.8,
    vestibularX: 5.5,
    vestibularY: 290.0,
    lingualX: 60.5,
    lingualY: 290.0,
    labelX: -18.0,
    labelY: 290.0,
  },
];

const MIN_CROWN_DIMENSION_U = Math.min(
  ...BASE_Q1_SPECS.map((spec) => Math.min(spec.width, spec.height)),
);

export interface ToothGeometry {
  readonly canonicalId: string;
  readonly libId: string;
  readonly quadrant: QuadrantNumber;
  readonly arch: DentalArch;
  readonly side: DentalSide;
  readonly positionFromMidline: number;
  readonly fdi: string;
  readonly universal: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly width: number;
  readonly height: number;
  readonly cx: number;
  readonly cy: number;
  readonly vestibularX: number;
  readonly vestibularY: number;
  readonly lingualX: number;
  readonly lingualY: number;
  readonly labelX: number;
  readonly labelY: number;
}

export function quadrantForTooth(tooth: Pick<ToothIdentity, 'arch' | 'side'>): QuadrantNumber {
  if (tooth.arch === 'maxillary' && tooth.side === 'right') return 1;
  if (tooth.arch === 'maxillary' && tooth.side === 'left') return 2;
  if (tooth.arch === 'mandibular' && tooth.side === 'left') return 3;
  return 4;
}

const CANONICAL_TO_LIB = new Map<string, string>();
const LIB_TO_CANONICAL = new Map<string, string>();
const GEOMETRY_BY_CANONICAL = new Map<string, ToothGeometry>();

function transformPoint(
  x: number,
  y: number,
  quadrant: QuadrantNumber,
): { readonly x: number; readonly y: number } {
  const mirrorX = quadrant === 2 || quadrant === 3;
  const mirrorY = quadrant === 3 || quadrant === 4;
  return {
    x: mirrorX ? ODONTOGRAM_VIEWBOX.width - x : x,
    y: mirrorY ? ODONTOGRAM_VIEWBOX.height - y : y,
  };
}

export const ODONTOGRAM_GEOMETRY: readonly ToothGeometry[] = permanentTeeth.map((tooth) => {
  const quadrant = quadrantForTooth(tooth);
  const meta = QUADRANT_META[quadrant];
  const libId = `${meta.libPrefix}${tooth.positionFromMidline}`;

  CANONICAL_TO_LIB.set(tooth.id, libId);
  LIB_TO_CANONICAL.set(libId, tooth.id);

  const spec = BASE_Q1_SPECS[tooth.positionFromMidline - 1];
  if (!spec) {
    throw new Error(`No existe especificación geométrica para posición ${tooth.positionFromMidline}.`);
  }

  const topLeft = transformPoint(spec.minX, spec.minY, quadrant);
  const bottomRight = transformPoint(spec.maxX, spec.maxY, quadrant);
  const center = transformPoint(spec.cx, spec.cy, quadrant);
  const vestibular = transformPoint(spec.vestibularX, spec.vestibularY, quadrant);
  const lingual = transformPoint(spec.lingualX, spec.lingualY, quadrant);
  const label = transformPoint(spec.labelX, spec.labelY, quadrant);

  const minX = Math.min(topLeft.x, bottomRight.x);
  const maxX = Math.max(topLeft.x, bottomRight.x);
  const minY = Math.min(topLeft.y, bottomRight.y);
  const maxY = Math.max(topLeft.y, bottomRight.y);

  const geometry: ToothGeometry = {
    canonicalId: tooth.id,
    libId,
    quadrant,
    arch: tooth.arch,
    side: tooth.side,
    positionFromMidline: tooth.positionFromMidline,
    fdi: tooth.fdi,
    universal: tooth.universal,
    minX,
    maxX,
    minY,
    maxY,
    width: spec.width,
    height: spec.height,
    cx: center.x,
    cy: center.y,
    vestibularX: vestibular.x,
    vestibularY: vestibular.y,
    lingualX: lingual.x,
    lingualY: lingual.y,
    labelX: label.x,
    labelY: label.y,
  };

  GEOMETRY_BY_CANONICAL.set(tooth.id, geometry);
  return geometry;
});

/** Convierte un ID canónico (`permanent:arch:side:position`) al ID visual real en `react-native-odontogram@0.1.0`. */
export function canonicalToLibToothId(canonicalId: string): string {
  const libId = CANONICAL_TO_LIB.get(canonicalId);
  if (!libId) {
    throw new Error(`Identidad dental canónica no soportada: ${canonicalId}`);
  }
  return libId;
}

/** Convierte un ID de `react-native-odontogram@0.1.0` (`teeth-11..48`) al ID canónico del dominio. */
export function libToCanonicalToothId(libId: string): string {
  const canonicalId = LIB_TO_CANONICAL.get(libId);
  if (!canonicalId) {
    throw new Error(`Identificador de odontograma no soportado: ${libId}`);
  }
  return canonicalId;
}

export function getToothGeometry(canonicalId: string): ToothGeometry {
  const geometry = GEOMETRY_BY_CANONICAL.get(canonicalId);
  if (!geometry) {
    throw new Error(`No existe geometría de odontograma para: ${canonicalId}`);
  }
  return geometry;
}

export function getQuadrantGeometries(quadrant: QuadrantNumber): readonly ToothGeometry[] {
  return ODONTOGRAM_GEOMETRY.filter((item) => item.quadrant === quadrant);
}

export interface ToothCrownVisual {
  readonly fillColor: string;
  readonly outlineColor: string;
  readonly label: string;
}

function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Paleta de corona completa derivada exclusivamente de tokens Porcelana (`tokens.ts`).
 * Cada estado clínico tiñe la corona entera sin puntos, círculos ni marcas superpuestas.
 * Las 32 piezas (incluidas las marcadas como ausentes) siempre mantienen su corona visible.
 */
export const TOOTH_CROWN_VISUAL: Readonly<Record<ToothStatus, ToothCrownVisual>> = {
  healthy: {
    fillColor: anatomy.enamel,
    outlineColor: anatomy.fissure,
    label: 'Sin hallazgos registrados',
  },
  observation: {
    fillColor: hexWithAlpha(clinical.observation.mark, 0.3),
    outlineColor: clinical.observation.mark,
    label: clinical.observation.label,
  },
  in_treatment: {
    fillColor: hexWithAlpha(clinical.in_treatment.mark, 0.28),
    outlineColor: clinical.in_treatment.mark,
    label: clinical.in_treatment.label,
  },
  urgent: {
    fillColor: hexWithAlpha(clinical.urgent.mark, 0.28),
    outlineColor: clinical.urgent.mark,
    label: clinical.urgent.label,
  },
  missing: {
    fillColor: hexWithAlpha(clinical.missing.mark, 0.34),
    outlineColor: clinical.missing.mark,
    label: clinical.missing.label,
  },
};

/**
 * Construye los grupos `teethConditions` para `<NativeOdontogram showHalf="full" layout="circle" readOnly />`.
 * - «Sin hallazgos registrados» (`healthy`) usa esmalte blanco natural (`anatomy.enamel`) y trazo `anatomy.fissure`.
 * - Nunca colorea por presupuesto: solo refleja el estado clínico confirmado por el paciente.
 * - Todas las 32 piezas (incluidas `missing` como FDI 38 o 18) conservan su corona visible y seleccionable.
 */
export function buildOdontogramConditions(
  teeth: readonly PatientTooth[],
): ToothConditionGroup[] {
  const byStatus: Record<ToothStatus, string[]> = {
    healthy: [],
    observation: [],
    in_treatment: [],
    urgent: [],
    missing: [],
  };

  for (const tooth of teeth) {
    byStatus[tooth.status].push(canonicalToLibToothId(tooth.id));
  }

  const orderedStatuses: readonly ToothStatus[] = [
    'healthy',
    'observation',
    'in_treatment',
    'urgent',
    'missing',
  ];

  const groups: ToothConditionGroup[] = [];
  for (const status of orderedStatuses) {
    const ids = byStatus[status];
    if (ids.length === 0) continue;
    const visual = TOOTH_CROWN_VISUAL[status];
    groups.push({
      label: visual.label,
      teeth: ids,
      outlineColor: visual.outlineColor,
      fillColor: visual.fillColor,
    });
  }

  return groups;
}

/**
 * Regla de selección directa en vista completa (DESIGN.md §12.3):
 * `minHit = min(rectángulo táctil de la corona) × escala`.
 * En puntero grueso/táctil exige ≥ 48 dp; con puntero fino (ratón) ≥ 32 dp.
 */
export function canDirectSelectInFullView(
  stageWidth: number,
  isFinePointer: boolean,
): boolean {
  if (!Number.isFinite(stageWidth) || stageWidth <= 0) return false;
  const baseScale = stageWidth / STAGE_VIEWBOX.width;
  const minHit = MIN_CROWN_DIMENSION_U * baseScale;
  return minHit >= (isFinePointer ? MIN_DIRECT_FINE_DP : MIN_DIRECT_TOUCH_DP);
}

export interface QuadrantViewportMetrics {
  readonly quadrant: QuadrantNumber | null;
  readonly fullWidth: number;
  readonly fullHeight: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly baseScale: number;
  readonly zoomScale: number;
  readonly effectiveUnitScale: number;
  readonly translateX: number;
  readonly translateY: number;
}

const FOCUSED_VERTICAL_PADDING = 10;

export function computeOdontogramViewport(
  quadrant: QuadrantNumber | null,
  stageWidth: number,
): QuadrantViewportMetrics {
  const safeWidth = Math.max(240, stageWidth);
  const baseScale = safeWidth / STAGE_VIEWBOX.width;
  const fullHeight = Math.round(STAGE_VIEWBOX.height * baseScale);

  if (quadrant === null) {
    return {
      quadrant: null,
      fullWidth: safeWidth,
      fullHeight,
      viewportWidth: safeWidth,
      viewportHeight: fullHeight,
      baseScale,
      zoomScale: 1,
      effectiveUnitScale: baseScale,
      translateX: 0,
      translateY: 0,
    };
  }

  const bounds = QUADRANT_META[quadrant].bounds;
  const boundsWidthU = bounds.maxX - bounds.minX;
  const boundsHeightU = bounds.maxY - bounds.minY;

  const maxFittingScale = safeWidth / (boundsWidthU * baseScale);
  const zoomScale = Math.max(
    MIN_QUADRANT_ZOOM_SCALE,
    Math.min(TARGET_QUADRANT_ZOOM_SCALE, maxFittingScale),
  );
  const effectiveUnitScale = baseScale * zoomScale;

  const centerX0 = safeWidth / 2;
  const centerY0 = fullHeight / 2;

  const boundsCenterX = ((bounds.minX + bounds.maxX) / 2 - STAGE_VIEWBOX.minX) * baseScale;
  const boundsTopY = (bounds.minY - STAGE_VIEWBOX.minY) * baseScale;

  const translateX = -(boundsCenterX - centerX0) * zoomScale;
  const translateY =
    FOCUSED_VERTICAL_PADDING - centerY0 - (boundsTopY - centerY0) * zoomScale;
  const viewportHeight = Math.ceil(
    boundsHeightU * effectiveUnitScale + FOCUSED_VERTICAL_PADDING * 2,
  );

  return {
    quadrant,
    fullWidth: safeWidth,
    fullHeight,
    viewportWidth: safeWidth,
    viewportHeight,
    baseScale,
    zoomScale,
    effectiveUnitScale,
    translateX,
    translateY,
  };
}

export interface ToothHitRect {
  readonly canonicalId: string;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly centerX: number;
  readonly centerY: number;
}

/**
 * Calcula los rectángulos táctiles reales (`Pressable` RN) en coordenadas del viewport actual.
 * Al enfocar un cuadrante, cada una de las 8 piezas garantiza al menos 48 × 48 dp (`size.touch`).
 */
export function computeToothHitRects(
  quadrant: QuadrantNumber | null,
  stageWidth: number,
): readonly ToothHitRect[] {
  const viewport = computeOdontogramViewport(quadrant, stageWidth);
  const items = quadrant === null ? ODONTOGRAM_GEOMETRY : getQuadrantGeometries(quadrant);
  const centerX0 = viewport.fullWidth / 2;
  const centerY0 = viewport.fullHeight / 2;
  const minHit = quadrant === null ? 0 : MIN_DIRECT_TOUCH_DP;

  return items.map((item) => {
    const rawCx = (item.cx - STAGE_VIEWBOX.minX) * viewport.baseScale;
    const rawCy = (item.cy - STAGE_VIEWBOX.minY) * viewport.baseScale;
    const screenCx = (rawCx - centerX0) * viewport.zoomScale + centerX0 + viewport.translateX;
    const screenCy = (rawCy - centerY0) * viewport.zoomScale + centerY0 + viewport.translateY;

    const width = Math.max(Math.round(item.width * viewport.effectiveUnitScale), minHit);
    const height = Math.max(Math.round(item.height * viewport.effectiveUnitScale), minHit);

    const unclampedLeft = Math.round(screenCx - width / 2);
    const unclampedTop = Math.round(screenCy - height / 2);

    const left = Math.max(0, Math.min(viewport.viewportWidth - width, unclampedLeft));
    const top = Math.max(0, Math.min(viewport.viewportHeight - height, unclampedTop));

    return {
      canonicalId: item.canonicalId,
      left,
      top,
      width,
      height,
      centerX: screenCx,
      centerY: screenCy,
    };
  });
}

export interface QuadrantHitZone {
  readonly quadrant: QuadrantNumber;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Calcula las 4 zonas táctiles de cuadrante para la vista completa en pantallas táctiles/angostas. */
export function computeQuadrantHitZones(stageWidth: number): readonly QuadrantHitZone[] {
  const viewport = computeOdontogramViewport(null, stageWidth);
  const halfWidth = Math.floor(viewport.viewportWidth / 2);
  const upperBottom = Math.round((332 - STAGE_VIEWBOX.minY) * viewport.baseScale);
  const lowerTop = Math.round((362 - STAGE_VIEWBOX.minY) * viewport.baseScale);
  const lowerHeight = Math.max(size.touch, viewport.viewportHeight - lowerTop);

  return [
    { quadrant: 1, left: 0, top: 0, width: halfWidth, height: upperBottom },
    {
      quadrant: 2,
      left: halfWidth,
      top: 0,
      width: viewport.viewportWidth - halfWidth,
      height: upperBottom,
    },
    {
      quadrant: 3,
      left: halfWidth,
      top: lowerTop,
      width: viewport.viewportWidth - halfWidth,
      height: lowerHeight,
    },
    { quadrant: 4, left: 0, top: lowerTop, width: halfWidth, height: lowerHeight },
  ];
}

export function toothShortLocation(tooth: Pick<ToothIdentity, 'arch' | 'side'>): string {
  const archShort = tooth.arch === 'maxillary' ? 'sup.' : 'inf.';
  const sideShort = tooth.side === 'right' ? 'der.' : 'izq.';
  return `${archShort} ${sideShort}`;
}

export function toothFullLocation(tooth: Pick<ToothIdentity, 'arch' | 'side'>): string {
  const archFull = tooth.arch === 'maxillary' ? 'superior' : 'inferior';
  const sideFull = tooth.side === 'right' ? 'derecho' : 'izquierdo';
  return `${archFull} ${sideFull}`;
}

export function toothAccessibleDescription(
  tooth: PatientTooth,
  notation: OdontogramNotation,
): string {
  const code = tooth[notation];
  const parts = [`Pieza ${code}, ${tooth.name} ${toothFullLocation(tooth)}`];

  if (tooth.status === 'healthy') {
    parts.push('Sin hallazgos registrados');
  } else {
    parts.push(clinical[tooth.status].label);
  }

  const budgetCount = tooth.budgetedProcedureCount ?? 0;
  if (budgetCount === 1) {
    parts.push('1 prestación presupuestada');
  } else if (budgetCount > 1) {
    parts.push(`${budgetCount} prestaciones presupuestadas`);
  }

  return `${parts.join('. ')}.`;
}
