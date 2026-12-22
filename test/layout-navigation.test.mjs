import test from 'node:test';
import assert from 'node:assert/strict';
import { DxfLoader, normalizeDwgDatabase } from '../dist/cad-viewer.es.js';

test('DWG preserves real layout order and the owner handles without retaining raw drawings', () => {
  const document = normalizeDwgDatabase({ entities: [], objects: { LAYOUT: [
    { layoutName: 'East plan', tabOrder: 1, paperSpaceTableId: 'a1' },
    { layoutName: 'Model', tabOrder: 0, paperSpaceTableId: 'b2' }
  ] } });
  assert.deepEqual(document.metadata.layouts, [
    { name: 'Model', order: 0, blockRecord: 'B2', model: true },
    { name: 'East plan', order: 1, blockRecord: 'A1', model: false }
  ]);
  assert.equal(document.raw, undefined);
});

test('DXF maps entities to the layout BLOCK_RECORD, not to the layout dictionary', async () => {
  const pairs = [
    0, 'SECTION', 2, 'ENTITIES',
    0, 'LINE', 5, '10A', 330, 'A1', 100, 'AcDbEntity', 8, '0', 100, 'AcDbLine', 10, 0, 20, 0, 11, 20, 21, 10,
    0, 'ENDSEC', 0, 'SECTION', 2, 'OBJECTS',
    0, 'LAYOUT', 5, '1CD', 330, 'DEAD', 100, 'AcDbPlotSettings', 1, '', 100, 'AcDbLayout', 1, 'East plan', 71, 1, 330, 'A1',
    0, 'LAYOUT', 5, '1CE', 330, 'DEAD', 100, 'AcDbLayout', 1, 'Model', 71, 0, 330, 'B2',
    0, 'ENDSEC', 0, 'EOF'
  ];
  const { document } = await new DxfLoader().load({ fileName:'layouts.dxf', buffer: Buffer.from(pairs.join('\n')+'\n') });
  assert.deepEqual(document.metadata.layouts.map(layout => [layout.name, layout.blockRecord]), [['Model','B2'],['East plan','A1']]);
  assert.equal(document.entities.find(e => e.handle === '10A').ownerBlockRecordHandle, 'A1');
});
