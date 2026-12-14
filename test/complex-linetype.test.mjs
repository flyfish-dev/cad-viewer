import test from 'node:test';
import assert from 'node:assert/strict';
import { createDashedCadPrimitives, resolveCadLinePattern, transformCadLineTypeGlyph } from '../dist/cad-viewer.es.js';

const pattern = [
  { length: 10 },
  { length: -1, elementTypeFlag: 4, shapeNumber: 13, scale: 1, fontName: 'sample.shx' },
  { length: -1 }
];

function resolve(entity = {}, runs = pattern, format = 'dwg') {
  return resolveCadLinePattern({ type: 'LINE', lineType: 'Symbols', ...entity }, {
    format, header: {}, lineTypes: { Symbols: { name: 'Symbols', pattern: runs } }
  });
}

test('a complex gap advances the cursor before stamping its SHX path', () => {
  const resolved = resolve();
  assert.equal(resolved.runs[1].draw, false);
  assert.equal(resolved.runs[1].marker, false, 'no start dot on a gap');
  const result = createDashedCadPrimitives([{ x: 0, y: 0 }, { x: 200, y: 0 }], false, resolved);
  assert.equal(result.markers.length, 16);
  assert.equal(result.markers[0].point.x, 10);
  assert.equal(result.markers.at(-1).point.x, 190);
  assert.equal(result.segments[0][1].x, 9);
  assert.equal(result.segments.at(-1)[0].x, 191);
  assert.equal(result.segments.at(-1)[1].x, 200);
  assert.equal(result.markers[0].fallbackPoint, result.dots[0]);
});

test('centered complex geometry scales with its gap and remains continuous at the tips', () => {
  const resolved = resolve({ lineTypeScale: 10 });
  const result = createDashedCadPrimitives([{ x: 0, y: 0 }, { x: 200, y: 0 }], false, resolved);
  assert.equal(result.markers.length, 1);
  assert.equal(result.markers[0].scale, 10);
  const glyph = { polylines: [[{ x: -1, y: 0 },{ x: 0, y: 3 },{ x: 0, y: -3 },{ x: 1, y: 0 }]] };
  const points = transformCadLineTypeGlyph(result.markers[0], glyph)[0];
  assert.deepEqual(points, [{ x: 90, y: 0 }, { x: 100, y: 30 }, { x: 100, y: -30 }, { x: 110, y: 0 }]);
  assert.ok(Math.abs(result.segments[0][1].x - points[0].x) < 1e-9);
  assert.ok(Math.abs(result.segments[1][0].x - points[3].x) < 1e-9);
});

test('short paths stay solid; a polyline restarts at each authored vertex unless PLINEGEN is set', () => {
  const points = [{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 8 }];
  const perEdge = createDashedCadPrimitives(points, false, resolve({ type: 'LWPOLYLINE', flag: 0 }));
  assert.deepEqual(perEdge.segments, [[points[0], points[1]], [points[1], points[2]]]);
  assert.equal(perEdge.markers, undefined);
  for (const [format, flag] of [['dxf', 128], ['dwg', 256]]) {
    const through = createDashedCadPrimitives(points, false, resolve({ type: 'LWPOLYLINE', flag }, pattern, format));
    assert.equal(through.markers.length, 1);
    assert.deepEqual(through.markers[0].point, points[1]);
  }
});

test('opposite, offset inserts meet after advancing across a pair of gaps', () => {
  const resolved = resolve({}, [
    { length: 2 },
    { length: -1, elementTypeFlag: 4, shapeNumber: 1, offsetX: -1 },
    { length: -2, elementTypeFlag: 4, shapeNumber: 1, rotation: Math.PI, offsetX: 1 },
    { length: -1 },
  ]);
  const result = createDashedCadPrimitives([{ x: 0, y: 0 }, { x: 0, y: 8 }], false, resolved);
  assert.deepEqual(result.markers.map(m => m.point), [{ x: 0, y: 2 }, { x: 0, y: 6 }]);
  assert.deepEqual(result.markers.map(m => m.angle), [Math.PI / 2, Math.PI * 1.5]);
});

test('shared anchors deduplicate repeated SHX inserts but preserve a second offset', () => {
  const stamp = pattern[1];
  const resolved = resolve({}, [pattern[0], stamp, { ...stamp, length: 0 },
    { ...stamp, length: 0, offsetY: 2 }, pattern[2]]);
  const result = createDashedCadPrimitives([{ x: 0, y: 0 }, { x: 12, y: 0 }], false, resolved);
  assert.deepEqual(result.dots, [{ x: 6, y: 0 }]);
  assert.deepEqual(result.markers.map(m => m.point), [{ x: 6, y: 0 }, { x: 6, y: 2 }]);
  assert.ok(result.markers.every(m => m.fallbackPoint === result.dots[0]));
});

test('text on a negative run retains its baseline offset and never creates a positive dash', () => {
  const resolved = resolve({}, [{ length: 4 }, { length: -2, elementTypeFlag: 2, text: 'A', offsetX: -1 }]);
  const result = createDashedCadPrimitives([{ x: 0, y: 0 }, { x: 10, y: 0 }], false, resolved);
  assert.equal(result.segments.length, 2);
  assert.equal(result.markers[0].text, 'A');
  assert.equal(result.markers[0].point.x, 5);
});
