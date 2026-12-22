# Rebuilding the offline CAD runtime

This revision of the CAD viewer contains the editable CAD sources, including the on-demand entry in `demo/local-viewer.ts`. The patches here complete the DWF and LibreDWG inputs. Use the pinned revisions below, even if the default branches have moved. Keep the original licenses, attribution, source links, the File Viewer integration archive and its notice with the binaries. See [LICENSE](../../LICENSE) and [NOTICE](../../NOTICE) and the license files in each linked source tree.

* [DWF and XPS](https://github.com/flyfish-dev/dwf-viewer/tree/274e7c86af0c97c569176c43ff317e92b0e30584) plus [dwf.patch](dwf.patch) for part resolution, zoom and event cleanup.
* [LibreDWG Web](https://github.com/mlightcad/libredwg-web/tree/b70b5573a6bf2345e5fb10f2adff7fb74a8123c5) plus [dwg.patch](dwg.patch) for the embind registration and legacy value return. [rebuild-dwg.sh](rebuild-dwg.sh) builds the static JS bindings with dynamic execution disabled.
* [File Viewer CAD integration](https://github.com/flyfish-dev/file-viewer/tree/c27de0040ee77ccb915d6b97e2ec418026114484/packages/renderers/cad) includes the original corresponding source ZIP. The four checksums here refer to the offline variant.

## Build

From this checkout, use Node 24, npm, git, GitHub CLI, Autotools and Emscripten 7.0.0-git (Clang 24.0.0git, zlib port). Use a clean directory for each source tree. For the small DWF C module use Ubuntu clang and lld 21.1.8-6ubuntu1. In a separate toolchain environment, copy the resulting `dwfv-render.wasm` into the output directory.

```sh
set -eu
cad="$PWD"
spec="$cad/corresponding-source/offline"
work=$(mktemp -d)
mkdir "$work/dwg" "$work/dwf" "$work/out"
gh api repos/mlightcad/libredwg-web/tarball/b70b5573a6bf2345e5fb10f2adff7fb74a8123c5 | tar -xz -C "$work/dwg" --strip-components=1
gh api repos/flyfish-dev/dwf-viewer/tarball/274e7c86af0c97c569176c43ff317e92b0e30584 | tar -xz -C "$work/dwf" --strip-components=1
(cd "$work/dwg" && sh "$spec/rebuild-dwg.sh")
cp "$work/dwg/build-wasm/libredwg-web.js" "$work/dwg/build-wasm/libredwg-web.wasm" "$work/out/"
(
  cd "$work/dwf"
  git apply "$spec/dwf.patch"
  npm ci --ignore-scripts --no-audit --no-fund
  node node_modules/typescript/bin/tsc -p tsconfig.json
  node --test scripts/xps-paths.test.mjs
  export PATH="/usr/lib/llvm-21/bin:$PATH"
  mv wasm/dwfv-render.prebuilt.wasm "$work/"
  SKIP_WASM_BUILD=0 bash scripts/build-wasm.sh
  cp public/dwfv-render.wasm "$work/out/"
)
npm ci --ignore-scripts --no-audit --no-fund
node node_modules/vite/bin/vite.js build --config vite.worker.config.ts
gh api -H 'Accept: application/vnd.github.raw+json' 'repos/flyfish-dev/file-viewer/contents/packages/components/web-full/scripts/offline-asset-sanitize.mjs?ref=c27de0040ee77ccb915d6b97e2ec418026114484' > "$work/sanitize.mjs"
(cd "$work" && echo 'feffb3267d4edde0a657316ff53a32b9acf1516cf7c27236b612d949a2c1870d  sanitize.mjs' | shasum -a 256 -c -)
node --input-type=module - "$work" <<'JS'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const work = process.argv[2]
const { sanitizeOfflineAssetText } = await import(pathToFileURL(work + '/sanitize.mjs'))
const path = 'dist/wasm/dwg-worker.js'
writeFileSync(work + '/out/dwg-worker.js', sanitizeOfflineAssetText(readFileSync(path, 'utf8'), path).output)
JS
(cd "$work/out" && shasum -a 256 -c "$spec/SHA256SUMS")
```

For the local demo, resolve the import of `../src` in `demo/main.ts` to `demo/local-viewer.ts`. For an embedding app, alias `@flyfish-dev/cad-viewer` to that entry. Use the aliases and LibreDWG runtime plugin from `vite.config.ts` and resolve `dwf-viewer` to the patched `$work/dwf/dist/index.js`. Serve the four outputs together at the viewer's configured WASM base, with the unchanged notices and other supporting assets. This keeps Worker rendering available and loads the same parser on demand in environments without a Worker.
