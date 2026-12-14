import type { CadDocument, CadEntity, CadLayer, CadLineType, CadPoint2D } from './types.js';
import type { CadShxGlyph, CadShxGlyphResolver } from './shx.js';

export interface ResolvedCadLinePattern {
  name: string;
  /** Alternating world-unit draw/gap lengths, always starting with draw. */
  segments: number[];
  /** Exact signed-pattern semantics used by the renderers. Zero-length runs are marker events. */
  runs: ResolvedCadLinePatternRun[];
  period: number;
  /** A-alignment for complex patterns starting with a dash. */
  fit?: 'path' | 'edge';
}

export interface ResolvedCadLinePatternRun {
  draw: boolean;
  /** World-unit phase advance. A zero-length run does not change the pattern period. */
  length: number;
  /** A dot or insert at the start of a pen-down element (including zero). */
  marker: boolean;
  /** Source LTYPE element retained for complex shape/text placement. */
  element?: CadLineType['pattern'][number];
  /** Combined drawing, global and entity linetype scale. */
  globalScale: number;
}

export interface CadLineTypeMarker {
  kind: 'shape' | 'text';
  /** Unshifted event point used by the legacy dot fallback. */
  fallbackPoint: CadPoint2D;
  point: CadPoint2D;
  angle: number;
  scale: number;
  shapeNumber?: number;
  text?: string;
  fontName?: string;
}

export interface CadDashedPrimitives {
  segments: Array<readonly [CadPoint2D, CadPoint2D]>;
  dots: CadPoint2D[];
  markers?: CadLineTypeMarker[];
}

const DEFAULT_MAX_DASH_PRIMITIVES = 100_000;

const BY_LAYER = new Set(['', 'bylayer', '15']);
const BY_BLOCK = new Set(['byblock', '14']);
const CONTINUOUS = new Set(['continuous', '16']);

const refKey = (value: unknown) => String(value ?? '').trim().toLowerCase();

export function isByBlockLineType(value: unknown): boolean {
  return BY_BLOCK.has(refKey(value));
}

export function applyByBlockLineTypeInheritance(entity: CadEntity, parent: CadEntity, document?: CadDocument): CadEntity {
  if (!isByBlockLineType(entity.lineType)) return entity;
  const parentRef = resolveCadLineTypeReference(parent, document);
  return {
    ...entity,
    lineType: parentRef || 'Continuous',
    lineTypeScale: finitePositive(entity.lineTypeScale, 1) * finitePositive(parent.lineTypeScale, 1)
  };
}

export function resolveCadLineTypeReference(entity: CadEntity, document?: CadDocument): string {
  let reference = String(entity.lineType ?? '').trim();
  const key = refKey(reference);
  if (BY_LAYER.has(key)) {
    reference = lookupLayer(document, entity.layer)?.lineType ?? 'Continuous';
  } else if (BY_BLOCK.has(key)) {
    reference = 'Continuous';
  }
  return reference || 'Continuous';
}

export function resolveCadLinePattern(entity: CadEntity, document?: CadDocument): ResolvedCadLinePattern | undefined {
  if (!document) return undefined;
  const reference = resolveCadLineTypeReference(entity, document);
  const key = refKey(reference);
  if (CONTINUOUS.has(key) || BY_LAYER.has(key) || BY_BLOCK.has(key)) return undefined;
  const definition = lookupLineType(document, reference);
  if (!definition?.pattern.length) return undefined;

  // CELTSCALE is the authoring default for new entities. Once an entity has a
  // stored lineTypeScale it replaces (rather than multiplies) that default.
  const entityScale = finitePositive(entity.lineTypeScale, finitePositive(document.header?.CELTSCALE, 1));
  const globalScale = finitePositive(document.header?.LTSCALE, 1) * entityScale;
  const runs = patternRuns(definition, globalScale);
  const period = runs.reduce((sum, run) => sum + run.length, 0);
  if (!Number.isFinite(period) || period <= 1e-9) return undefined;
  const hasGap = runs.some((run) => !run.draw && run.length > 1e-12);
  const hasMarker = runs.some((run) => run.marker || isComplexRun(run));
  if (!hasGap && !hasMarker) return undefined;
  const result: ResolvedCadLinePattern = { name: definition.name, segments: canvasDashSegments(runs, hasGap), runs, period };
  if (hasGap && runs[0].draw && runs[0].length > 0 && runs.some(isComplexRun)) {
    // DWG LWPOLYLINE uses bit 8 for PLINEGEN; DXF group 70 uses bit 7.
    // Do not restart the pattern at each point of a tessellated curve.
    const polyline = /^(?:LW)?POLYLINE(?:_?2D|_?3D)?$/.test(entity.type);
    const mask = document.format === 'dwg' && entity.type === 'LWPOLYLINE' ? 256 : 128;
    const continuous = entity.hasContinuousLinetypePattern === true || (Number(entity.flag) & mask) !== 0;
    result.fit = polyline && !continuous && !entity.vertices?.some(v => v.bulge) ? 'edge' : 'path';
  }
  return result;
}

export function createDashedCadSegments(
  points: CadPoint2D[],
  closed: boolean,
  pattern: ResolvedCadLinePattern
): Array<readonly [CadPoint2D, CadPoint2D]> {
  return createDashedCadPrimitives(points, closed, pattern).segments;
}

/**
 * Expand one path, respecting aligned per-edge patterns and PLINEGEN.
 * DXF zero-length dots and unavailable complex SHX glyphs are
 * returned as screen-space marker points instead of sub-pixel GL_LINES.
 */
export function createDashedCadPrimitives(
  points: CadPoint2D[],
  closed: boolean,
  pattern: ResolvedCadLinePattern,
  maxPrimitives = DEFAULT_MAX_DASH_PRIMITIVES
): CadDashedPrimitives {
  const valid = points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
  if (valid.length < 2 || pattern.runs.length === 0) return { segments: [], dots: [] };
  const edges: Array<readonly [CadPoint2D, CadPoint2D]> = [];
  for (let index = 0; index < valid.length - 1; index++) edges.push([valid[index], valid[index + 1]]);
  if (closed) edges.push([valid[valid.length - 1], valid[0]]);

  const finiteLimit = Number.isFinite(maxPrimitives) ? Math.max(1, Math.floor(maxPrimitives)) : DEFAULT_MAX_DASH_PRIMITIVES;
  const totalLength = edges.reduce((sum, [start, end]) => sum + Math.hypot(end.x - start.x, end.y - start.y), 0);
  const estimatedCycles = pattern.period > 1e-12 ? totalLength / pattern.period : Number.POSITIVE_INFINITY;
  const estimatedPrimitives = estimatedCycles * Math.max(1, pattern.runs.length);
  if (!Number.isFinite(estimatedPrimitives) || estimatedPrimitives > finiteLimit) {
    // A corrupt or microscopic pattern can otherwise expand one entity into
    // millions of allocations. Keeping the source edges visible is a safer
    // degradation than freezing the viewer or dropping the entity entirely.
    return { segments: edges, dots: [] };
  }

  const output: CadDashedPrimitives = { segments: [], dots: [] };
  let runIndex = 0;
  let remaining = pattern.runs[0].length;
  let markerPending = true;
  let cycles = Infinity;
  const align = (distance: number) => {
    runIndex = 0;
    markerPending = true;
    cycles = Math.floor(distance / pattern.period);
    // Retain full gaps and center complete repeats. A shorter path is solid.
    remaining = cycles ? (distance - cycles * pattern.period + pattern.runs[0].length) / 2 : Infinity;
  };
  if (pattern.fit === 'path' && !closed) align(totalLength);
  const addDot = (point: CadPoint2D) => {
    const previous = output.dots[output.dots.length - 1];
    if (previous && Math.hypot(previous.x - point.x, previous.y - point.y) <= 1e-10) return previous;
    output.dots.push(point);
    return point;
  };
  const advance = () => {
    runIndex = (runIndex + 1) % pattern.runs.length;
    if (runIndex === 0) cycles--;
    remaining = cycles === 0 ? Infinity : pattern.runs[runIndex].length;
    markerPending = true;
  };
  const addMarker = (run: ResolvedCadLinePatternRun, point: CadPoint2D, dx: number, dy: number, edgeLength: number) => {
    const marker = createLineTypeMarker(run, point, dx / edgeLength, dy / edgeLength);
    const fallback = addDot(point);
    if (!marker) return;
    marker.fallbackPoint = fallback;
    // Some producers repeat the same insert on the next zero-length run.
    // Preserve distinct offsets, angles and overlaid shapes at the same dot.
    const last = output.markers?.at(-1);
    if (last && last.fallbackPoint === fallback && last.kind === marker.kind &&
      last.fontName === marker.fontName && last.shapeNumber === marker.shapeNumber && last.text === marker.text &&
      last.angle === marker.angle && last.scale === marker.scale &&
      last.point.x === marker.point.x && last.point.y === marker.point.y) return;
    (output.markers ??= []).push(marker);
  };
  for (const [start, end] of edges) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    if (length <= 1e-14) continue;
    if (pattern.fit === 'edge') align(length);
    let offset = 0;
    while (offset < length - 1e-12) {
      let zeroRunCount = 0;
      while (remaining <= 1e-12 && zeroRunCount < pattern.runs.length) {
        const run = pattern.runs[runIndex];
        if (markerPending && run.marker) {
          const ratio = offset / length;
          const point = { x: start.x + dx * ratio, y: start.y + dy * ratio };
          if (isComplexRun(run)) addMarker(run, point, dx, dy, length);
          else addDot(point);
        }
        advance();
        zeroRunCount++;
      }
      if (remaining <= 1e-12) break;
      const run = pattern.runs[runIndex];
      if (markerPending) {
        if (run.marker && run.draw) {
          const ratio = offset / length;
          const point = { x: start.x + dx * ratio, y: start.y + dy * ratio };
          if (isComplexRun(run)) addMarker(run, point, dx, dy, length);
          else addDot(point);
        }
        markerPending = false;
      }
      const take = Math.min(remaining, length - offset);
      if (run.draw && take > 1e-12) {
        const from = offset / length;
        const to = (offset + take) / length;
        output.segments.push([
          { x: start.x + dx * from, y: start.y + dy * from },
          { x: start.x + dx * to, y: start.y + dy * to }
        ]);
      }
      offset += take;
      remaining -= take;
      if (remaining <= 1e-12) {
        // A complex negative descriptor advances through a gap. Its insert
        // is relative to the end of that gap, even across a polyline vertex.
        if (!run.draw && isComplexRun(run)) {
          const ratio = offset / length;
          addMarker(run, { x: start.x + dx * ratio, y: start.y + dy * ratio }, dx, dy, length);
        }
        advance();
      }
    }
  }
  return output;
}

function patternRuns(definition: CadLineType, scale: number): ResolvedCadLinePatternRun[] {
  const out: ResolvedCadLinePatternRun[] = [];
  for (const element of definition.pattern) {
    const length = Number(element.length);
    const complex = (Number(element.elementTypeFlag) & 6) !== 0;
    if (!Number.isFinite(length)) continue;
    // Group 49 keeps its sign semantics even when group 74 attaches a shape
    // or text glyph: positive is a baseline dash, negative is a gap and zero
    // is a dot. The glyph is an additional marker, not a replacement dash.
    out.push({
      draw: length >= 0,
      length: Math.abs(length) * scale,
      marker: length === 0 || (length > 0 && complex),
      element,
      globalScale: scale
    });
  }
  return out;
}

export function transformCadLineTypeGlyph(marker: CadLineTypeMarker, glyph: CadShxGlyph): CadPoint2D[][] {
  const cosine = Math.cos(marker.angle);
  const sine = Math.sin(marker.angle);
  return glyph.polylines.map((polyline) => polyline.map((point) => {
    const x = point.x * marker.scale;
    const y = point.y * marker.scale;
    return {
      x: marker.point.x + x * cosine - y * sine,
      y: marker.point.y + x * sine + y * cosine
    };
  }));
}

/** Resolve each insert once for either backend. Use the original fallback
 * point identity instead of searching and splicing the dot list per glyph. */
export function drawLineTypeGlyphs(
  primitives: CadDashedPrimitives,
  resolver: CadShxGlyphResolver,
  stroke: (points: CadPoint2D[]) => void
): CadPoint2D[] {
  if (!primitives.markers?.length) return primitives.dots;
  const rendered = new Set<CadPoint2D>();
  let remaining = DEFAULT_MAX_DASH_PRIMITIVES * 10;
  for (const marker of primitives.markers) {
    const glyph = marker.kind === 'shape'
      ? resolver.resolveShape(Number(marker.shapeNumber), marker.fontName)
      : resolver.resolveText(marker.text ?? '', marker.fontName);
    if (!glyph) continue;
    // A tiny dash with a very intricate glyph must have a finite expansion.
    for (const line of glyph.polylines) {
      remaining -= line.length;
      if (remaining < 0) break;
    }
    if (remaining < 0) break;
    for (const line of transformCadLineTypeGlyph(marker, glyph)) {
      if (line.length < 2) continue;
      stroke(line);
      rendered.add(marker.fallbackPoint);
    }
  }
  return primitives.dots.filter(point => !rendered.has(point));
}

function isComplexRun(run: ResolvedCadLinePatternRun): boolean {
  return (Number(run.element?.elementTypeFlag) & 6) !== 0;
}

function createLineTypeMarker(
  run: ResolvedCadLinePatternRun,
  point: CadPoint2D,
  tangentX: number,
  tangentY: number
): CadLineTypeMarker | undefined {
  const element = run.element;
  const flag = Number(element?.elementTypeFlag ?? 0);
  if (!element || flag === 0) return undefined;

  const offsetX = finiteNumber(element.offsetX, 0) * run.globalScale;
  const offsetY = finiteNumber(element.offsetY, 0) * run.globalScale;
  const rotation = finiteNumber(element.rotation, 0);
  const tangentAngle = Math.atan2(tangentY, tangentX);
  const markerPoint = {
    x: point.x + tangentX * offsetX - tangentY * offsetY,
    y: point.y + tangentY * offsetX + tangentX * offsetY
  };
  const common = {
    fallbackPoint: point,
    point: markerPoint,
    angle: (flag & 1) === 1 ? rotation : tangentAngle + rotation,
    scale: Math.abs(finiteNumber(element.scale, 1) * run.globalScale),
    fontName: element.fontName
  };

  const shapeNumber = Number(element.shapeNumber);
  if ((flag & 4) === 4 && Number.isFinite(shapeNumber)) {
    return { ...common, kind: 'shape', shapeNumber: Math.trunc(shapeNumber) };
  }
  if ((flag & 2) === 2 && element.text) {
    return { ...common, kind: 'text', text: element.text };
  }
  return undefined;
}

function canvasDashSegments(runs: ResolvedCadLinePatternRun[], hasGap: boolean): number[] {
  if (!hasGap) return [];
  const merged: Array<{ draw: boolean; length: number }> = [];
  for (const run of runs) {
    if (run.length <= 1e-12) continue;
    const previous = merged[merged.length - 1];
    if (previous?.draw === run.draw) previous.length += run.length;
    else merged.push({ draw: run.draw, length: run.length });
  }
  const segments: number[] = [];
  for (const run of merged) {
    const expectedDraw = segments.length % 2 === 0;
    if (run.draw !== expectedDraw) segments.push(1e-9);
    segments.push(run.length);
  }
  if (segments.length % 2 === 1) segments.push(1e-9);
  return segments;
}

function lookupLineType(document: CadDocument, reference: string): CadLineType | undefined {
  const key = refKey(reference);
  const lineTypes = document.lineTypes ?? {};
  return lineTypes[reference]
    ?? lineTypes[key]
    ?? Object.values(lineTypes).find((lineType) => refKey(lineType.name) === key || refKey(lineType.handle) === key);
}

function lookupLayer(document: CadDocument | undefined, name: string | undefined): CadLayer | undefined {
  if (!document || !name) return undefined;
  return document.layers[name]
    ?? document.layers[name.toLowerCase()]
    ?? Object.values(document.layers).find((layer) => layer.name.toLowerCase() === name.toLowerCase());
}

function finitePositive(value: unknown, fallback: number): number {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function finiteNumber(value: unknown, fallback: number): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}
