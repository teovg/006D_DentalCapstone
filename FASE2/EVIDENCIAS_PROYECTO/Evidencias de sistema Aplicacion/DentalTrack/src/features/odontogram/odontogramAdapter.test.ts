import { describe, expect, it } from 'vitest';

import { demoPatientTeeth, permanentTeeth } from '../../domain/teeth/catalog';
import type { PatientTooth } from '../../domain/teeth/types';
import { anatomy, clinical } from '../../ui/tokens';
import { CIRCLE_CROWN_PATHS, CIRCLE_QUADRANT_TRANSFORMS } from './toothCrownPaths';
import {
  buildOdontogramConditions,
  canDirectSelectInFullView,
  canonicalToLibToothId,
  computeOdontogramViewport,
  computeQuadrantHitZones,
  computeToothHitRects,
  getQuadrantGeometries,
  getToothGeometry,
  libToCanonicalToothId,
  MIN_DIRECT_TOUCH_DP,
  MIN_QUADRANT_ZOOM_SCALE,
  ODONTOGRAM_GEOMETRY,
  ODONTOGRAM_VIEWBOX,
  QUADRANT_ORDER,
  quadrantForTooth,
  STAGE_VIEWBOX,
} from './odontogramAdapter';

describe('odontogramAdapter — react-native-odontogram@0.1.0', () => {
  it('mapea biyectivamente las 32 piezas permanentes (canónico ↔ libId ↔ FDI/Universal)', () => {
    expect(permanentTeeth).toHaveLength(32);
    expect(ODONTOGRAM_GEOMETRY).toHaveLength(32);

    const seenLibIds = new Set<string>();
    const seenFdi = new Set<string>();
    const seenUniversal = new Set<string>();

    for (const tooth of permanentTeeth) {
      const libId = canonicalToLibToothId(tooth.id);
      expect(seenLibIds.has(libId)).toBe(false);
      seenLibIds.add(libId);

      const roundTrip = libToCanonicalToothId(libId);
      expect(roundTrip).toBe(tooth.id);

      const geometry = getToothGeometry(tooth.id);
      expect(geometry.fdi).toBe(tooth.fdi);
      expect(geometry.universal).toBe(tooth.universal);
      expect(geometry.libId).toBe(libId);

      seenFdi.add(geometry.fdi);
      seenUniversal.add(geometry.universal);
    }

    expect(seenLibIds.size).toBe(32);
    expect(seenFdi.size).toBe(32);
    expect(seenUniversal.size).toBe(32);
  });

  it('compensa el bug #1 de inversión de cuadrantes inferiores en layout="circle"', () => {
    const midX = ODONTOGRAM_VIEWBOX.width / 2;
    const midY = ODONTOGRAM_VIEWBOX.height / 2;

    for (const tooth of permanentTeeth) {
      const q = quadrantForTooth(tooth);
      const libId = canonicalToLibToothId(tooth.id);
      const geo = getToothGeometry(tooth.id);

      if (q === 1) {
        // Superior derecho del paciente → izquierda superior en pantalla → teeth-1*
        expect(libId).toBe(`teeth-1${tooth.positionFromMidline}`);
        expect(geo.cx).toBeLessThan(midX);
        expect(geo.cy).toBeLessThan(midY);
      } else if (q === 2) {
        // Superior izquierdo del paciente → derecha superior en pantalla → teeth-2*
        expect(libId).toBe(`teeth-2${tooth.positionFromMidline}`);
        expect(geo.cx).toBeGreaterThan(midX);
        expect(geo.cy).toBeLessThan(midY);
      } else if (q === 3) {
        // Inferior izquierdo del paciente (FDI 31–38) → derecha inferior en pantalla → librería usa teeth-4*
        expect(libId).toBe(`teeth-4${tooth.positionFromMidline}`);
        expect(geo.cx).toBeGreaterThan(midX);
        expect(geo.cy).toBeGreaterThan(midY);
      } else {
        // Inferior derecho del paciente (FDI 41–48) → izquierda inferior en pantalla → librería usa teeth-3*
        expect(libId).toBe(`teeth-3${tooth.positionFromMidline}`);
        expect(geo.cx).toBeLessThan(midX);
        expect(geo.cy).toBeGreaterThan(midY);
      }
    }

    // Casos clave explícitos
    expect(canonicalToLibToothId('permanent:maxillary:right:6')).toBe('teeth-16');
    expect(canonicalToLibToothId('permanent:maxillary:left:6')).toBe('teeth-26');
    expect(canonicalToLibToothId('permanent:mandibular:left:6')).toBe('teeth-46');
    expect(canonicalToLibToothId('permanent:mandibular:right:6')).toBe('teeth-36');
    expect(libToCanonicalToothId('teeth-36')).toBe('permanent:mandibular:right:6');
    expect(libToCanonicalToothId('teeth-46')).toBe('permanent:mandibular:left:6');
  });

  it('ubica etiquetas numéricas fuera de la arcada y marcas de presupuesto en borde interno', () => {
    const midX = ODONTOGRAM_VIEWBOX.width / 2;

    for (const geo of ODONTOGRAM_GEOMETRY) {
      // Etiqueta siempre dentro del STAGE_VIEWBOX
      expect(geo.labelX).toBeGreaterThanOrEqual(STAGE_VIEWBOX.minX);
      expect(geo.labelX).toBeLessThanOrEqual(STAGE_VIEWBOX.maxX);
      expect(geo.labelY).toBeGreaterThanOrEqual(STAGE_VIEWBOX.minY);
      expect(geo.labelY).toBeLessThanOrEqual(STAGE_VIEWBOX.maxY);

      // Pin vestibular más alejado del centro que el punto lingual/palatino
      const vestDistX = Math.abs(geo.vestibularX - midX);
      const lingDistX = Math.abs(geo.lingualX - midX);
      if (geo.positionFromMidline >= 3) {
        expect(vestDistX).toBeGreaterThan(lingDistX);
      }
      // En incisivos, vestibular está más hacia el borde exterior Y que lingual
      if (geo.positionFromMidline <= 2) {
        if (geo.arch === 'maxillary') {
          expect(geo.vestibularY).toBeLessThan(geo.lingualY);
          expect(geo.labelY).toBeLessThan(0);
        } else {
          expect(geo.vestibularY).toBeGreaterThan(geo.lingualY);
          expect(geo.labelY).toBeGreaterThan(ODONTOGRAM_VIEWBOX.height);
        }
      }
    }
  });

  it('construye teethConditions respetando Porcelana: healthy blanco natural, 32 piezas visibles (incl. FDI 38 ausente) y sin teñir por presupuesto', () => {
    const budgetedOnly: PatientTooth[] = permanentTeeth.map((tooth) => ({
      ...tooth,
      status: 'healthy',
      summary: 'Sin hallazgos registrados.',
      budgetedProcedureCount: tooth.fdi === '16' ? 2 : 0,
    }));

    const budgetedConditions = buildOdontogramConditions(budgetedOnly);
    expect(budgetedConditions).toHaveLength(1);
    expect(budgetedConditions[0]?.fillColor).toBe(anatomy.enamel);
    expect(budgetedConditions[0]?.outlineColor).toBe(anatomy.fissure);
    expect(budgetedConditions[0]?.teeth).toHaveLength(32);

    const teethWithMissing38: PatientTooth[] = demoPatientTeeth.map((tooth) =>
      tooth.fdi === '38' ? { ...tooth, status: 'missing' } : tooth,
    );
    const demoConditions = buildOdontogramConditions(teethWithMissing38);
    const byLabel = new Map(demoConditions.map((group) => [group.label, group]));

    expect(byLabel.get(clinical.in_treatment.label)?.teeth).toEqual(['teeth-16']);
    expect(byLabel.get(clinical.observation.label)?.teeth).toEqual(['teeth-26']);
    // FDI 46 (mandibular right 6) en demo es urgent → en librería es teeth-36
    expect(byLabel.get(clinical.urgent.label)?.teeth).toEqual(['teeth-36']);
    // FDI 18 (teeth-18) y FDI 38 (mandibular left 8 → teeth-48) siguen visibles con color sólido/tinte (nunca 'none')
    expect(byLabel.get(clinical.missing.label)?.teeth).toEqual(['teeth-18', 'teeth-48']);
    expect(byLabel.get(clinical.missing.label)?.fillColor).not.toBe('none');
    expect(byLabel.get(clinical.missing.label)?.outlineColor).toBe(clinical.missing.mark);

    // Todas las 32 piezas tienen condición asignada con color visible
    const totalRendered = demoConditions.reduce((sum, group) => sum + group.teeth.length, 0);
    expect(totalRendered).toBe(32);
    for (const group of demoConditions) {
      expect(group.fillColor).not.toBe('none');
      expect(group.outlineColor).not.toBe('none');
    }
  });

  it('expone las 32 zonas táctiles directas en vista completa (incl. FDI 38) sin zoom por cuadrante', () => {
    const stageWidth390 = 350;
    const viewport = computeOdontogramViewport(null, stageWidth390);
    expect(viewport.zoomScale).toBe(1);
    expect(viewport.viewportWidth).toBe(stageWidth390);

    const fullRects = computeToothHitRects(null, stageWidth390);
    expect(fullRects).toHaveLength(32);
    const hit38 = fullRects.find((rect) => rect.canonicalId === 'permanent:mandibular:left:8');
    expect(hit38).toBeDefined();
    expect(hit38!.width).toBeGreaterThan(0);
    expect(hit38!.height).toBeGreaterThan(0);

    for (const rect of fullRects) {
      expect(rect.left).toBeGreaterThanOrEqual(0);
      expect(rect.left + rect.width).toBeLessThanOrEqual(stageWidth390);
      expect(rect.top).toBeGreaterThanOrEqual(0);
      expect(rect.top + rect.height).toBeLessThanOrEqual(viewport.viewportHeight);
    }

    // Comprobación de utilidades geométricas existentes
    expect(canDirectSelectInFullView(520, true)).toBe(true);
    expect(computeQuadrantHitZones(280)).toHaveLength(4);
    for (const quadrant of QUADRANT_ORDER) {
      expect(getQuadrantGeometries(quadrant)).toHaveLength(8);
      const focusedViewport = computeOdontogramViewport(quadrant, 280);
      expect(focusedViewport.zoomScale).toBeGreaterThanOrEqual(MIN_QUADRANT_ZOOM_SCALE);
      const focusedRects = computeToothHitRects(quadrant, 280);
      for (const rect of focusedRects) {
        expect(rect.width).toBeGreaterThanOrEqual(MIN_DIRECT_TOUCH_DP);
        expect(rect.height).toBeGreaterThanOrEqual(MIN_DIRECT_TOUCH_DP);
      }
    }
  });

  it('rechaza identificadores inválidos de forma explícita', () => {
    expect(() => canonicalToLibToothId('permanent:maxillary:right:9')).toThrow();
    expect(() => libToCanonicalToothId('teeth-99')).toThrow();
  });

  it('cubre exactamente las 32 coronas anatómicas en CIRCLE_CROWN_PATHS × CIRCLE_QUADRANT_TRANSFORMS', () => {
    const renderedIds = new Set<string>();
    for (const quadrant of CIRCLE_QUADRANT_TRANSFORMS) {
      for (const crown of CIRCLE_CROWN_PATHS) {
        renderedIds.add(`${quadrant.prefix}${crown.name}`);
      }
    }
    expect(renderedIds.size).toBe(32);
    for (const geo of ODONTOGRAM_GEOMETRY) {
      expect(renderedIds.has(geo.libId)).toBe(true);
    }
  });
});
