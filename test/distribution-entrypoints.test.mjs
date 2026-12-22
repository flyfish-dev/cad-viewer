import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const name = '@flyfish-dev/cad-viewer';

test('CommonJS on supported Node loads the same public CAD/DWF implementation as import', async () => {
  // DWF itself is import-only. Node >=20.19 supports requiring our synchronous
  // ES module graph, instead of a UMD wrapper that tries require("dwf-viewer").
  const cjs = require(name);
  const esm = await import(name);
  for (const key of ['DxfLoader', 'DwfLoader', 'normalizeDwgDatabase']) {
    assert.equal(typeof cjs[key], 'function');
    assert.equal(cjs[key], esm[key]);
  }
});

test('standalone UMD users keep their browser global and externally supplied native DWF', async () => {
  const manifest = require('@flyfish-dev/cad-viewer/package.json');
  assert.equal(manifest.exports['.'].require, './dist/cad-viewer.umd.cjs');
  const context = { DwfViewerPackage: await import('dwf-viewer'), URL, performance, TextEncoder, TextDecoder };
  const umd = await readFile(new URL('../dist/cad-viewer.umd.cjs', import.meta.url), 'utf8');
  vm.runInNewContext(umd, context);
  assert.equal(typeof context.LightweightCadViewer.DxfLoader, 'function');
  assert.equal(new context.LightweightCadViewer.DwfLoader().accepts({ fileName: 'sheet.xps' }), true);
});
