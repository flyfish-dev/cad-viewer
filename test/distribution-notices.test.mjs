import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

test('standalone dist retains the original grants for copied binaries and bundled SHX code', async () => {
  const sources = {
    'cad-viewer-LICENSE.txt': 'LICENSE',
    'cad-viewer-NOTICE.txt': 'NOTICE',
    'dwf-viewer-LICENSE.txt': 'node_modules/dwf-viewer/LICENSE',
    'dwf-viewer-NOTICE.txt': 'node_modules/dwf-viewer/NOTICE',
    'shx-parser-LICENSE.txt': 'node_modules/@mlightcad/shx-parser/LICENSE'
  };
  for (const [out, source] of Object.entries(sources)) {
    assert.deepEqual(await read('dist/licenses/' + out), await read(source), out);
  }
  // The published LibreDWG Web npm tarball omits a license file. Pin the
  // original GPL text and the MIT grant from its source's exact jsmn revision.
  assert.equal(sha256(await read('dist/licenses/libredwg-web-GPL-3.0.txt')),
    '8ceb4b9ee5adedde47b31e975c1d90c73ad27b6b165a1dcd80c7c545eb65b903');
  const jsmn = await read('dist/licenses/jsmn-MIT.txt');
  const origin = Buffer.from('Original file: https://github.com/zserge/jsmn/blob/85695f3d5903b1cd5b4030efe50db3b4f5f3c928/LICENSE\n');
  assert.deepEqual(jsmn.subarray(-origin.length), origin);
  assert.equal(sha256(jsmn.subarray(0, -origin.length)), '4675b94a50d2afe811c52785463c854f1156056632cce17cc7133939eac8ed55');
});
