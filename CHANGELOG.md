# Changelog

## 0.8.6

- Expose the authored DWG/DXF model and paper layout names, tab order and owning block records without retaining a second copy of the raw drawing. Use this metadata to distinguish named layouts from arbitrary drawing layers.
- Pass host-supplied native labels into the DWF/DWFx/XPS viewer. DWF Viewer 0.6.9 also resolves absolute and relative FixedDocument page parts consistently.
- Include the original notices for bundled native and font components in standalone dist/ copies as well as the npm package.
- Fix the public CommonJS entry on supported Node versions by letting Node load the native ESM implementation. Browser UMD behavior and asset sizes do not change.

## 0.8.5

- Align complex SHX inserts to gap endpoints and keep short strokes continuous. Respect PLINEGEN and share fallback handling between Canvas2D and WebGL.
- Omit JS and declaration source maps from npm. Worker, WASM, type and stylesheet entries are unchanged.

## 0.8.4

### Fixed

- Decode CAD Unicode and text controls in one pass without exposing hexadecimal parameters, swallowing following text, or reinterpreting escaped literals.
- Preserve MTEXT reference width, attachment, line spacing and DWG text-style metrics across worker transfer. Canvas2D and WebGL share measured wrapping and text layout, including inline font, height and width overrides.
- Keep MTEXT layout consistent through zoom, rotated text and non-uniform block scaling, and use measured layout bounds for WebGL text culling.
- Preserve straight closed HATCH boundaries and compile their embedded line/dot pattern definitions once for both renderers. Restore all eight pattern fills in the supplied DWG, with island clipping, block transforms and bounded geometry generation.
- Fix DXF UTF-8/codepage detection and four-digit Unicode escapes, including attributes and BOM text (issue #5; contribution from PR #7).
- Restore DXF layer tables and their visible, frozen, locked, true-color, linetype and lineweight properties, including special layer names (issue #6; contribution from PR #8).

### Validation and remaining dependency work

- Reproduced the reported DWG text overflow with the supplied file and verified corrected wrapping with a real Canvas2D implementation.
- The DWF Gouraud opcode fix for issue #2 is prepared in `flyfish-dev/dwf-viewer` 0.6.8. This candidate retains the published `dwf-viewer@^0.6.7` dependency; issue #2 remains open until the upstream package is published and the lockfile is updated.
- Browser end-to-end acceptance remains separate from the local parser, Canvas and package checks because this execution environment blocks browser startup and local-file navigation.
- Curved/gradient HATCH boundaries and full SHX text-font fidelity remain outside this patch; unsupported hatch definitions retain diagnostics instead of being replaced with a fabricated solid fill.

## 0.8.2 (candidate, not published)

- Normalize DXF LINE vertices to start/end points, including lines in BLOCKs, without changing parser-owned data.
- Add `captureCanvas()` for Canvas2D, WebGL and native DWF/DWFx, redrawing before capture and including text overlays.
- Forward adaptive contrast options to the native DWF renderer. The 0.6.7 DWF candidate is required for native contrast; release it before this package.
- Update the development toolchain to supported Vite 7 and current Wrangler; keep library output at ES2018 for Vue 2 / Webpack 4 consumers.

## 0.8.1

- Added engine-level source/monochrome CAD render color policy.
- Preserved source colors, alpha, line styles, fills, text and ByBlock inheritance.
- Forwarded monochrome rendering to `dwf-viewer@0.6.6` for native DWF/DWFx/XPS.
- Exposed runtime color-mode APIs and regression coverage.

## 0.8.0 - 2026-07-22

### Added

- Added typed BOM extraction for block attributes, `MINSERT` quantities, cached native tables, DataTable, XDATA, XRECORD and high-confidence text grids.
- Added `CadViewer.getBom()`, `extractCadBom()`, and spreadsheet-safe CSV/JSON serializers.
- Added a compact BOM inspector and per-table CSV/full JSON downloads to the demo.

### Changed

- DataLink handling is metadata-only and never reads linked external files; unavailable cached cells are reported as structured warnings.
- XDATA and XRECORD application containers remain fully queryable through `sources`, but are opt-in so internal CAD caches do not flood the default BOM.
- Documented that native DWF/DWFx/XPS rendering does not currently expose normalized BOM metadata.

### Fixed

- Restored real DWG loading when LibreDWG 0.7.9 encounters a null complex-linetype STYLE reference, while preserving the upstream worker stack for diagnostics.
- Associated handleless R12 DXF `ATTRIB` and XDATA records by section/block context and entity order.
- Bounded secondary DXF metadata scans, sparse table coordinates, XRECORD/DataTable values, recursive quantities and text-grid reconstruction.
- Redacted DataLink connection strings from JSON by default and prevented spreadsheet formulas from executing in CSV exports.

## 0.7.0 - 2026-07-16

### Added

- Added complete external SHX reference handling for complex DWG linetypes, including missing/incompatible state reporting, browser-local parsing, required-glyph validation and cached shape/text outline rendering.
- Added `onReferenceStateChange`, `addReference()`, `addReferenceFile()`, `addReferenceBuffer()`, `removeReference()`, `clearReferences()`, `getReferenceState()`, `getMissingReferences()` and `getLoadedReferences()`.
- Added a contextual SHX upload control to the demo; supplied references rebuild Canvas2D or retained WebGL geometry without resetting the current view.

### Changed

- Preserved STYLE handles and resolved SHX font names from LibreDWG LTYPE data, including the converter field needed by the worker, library and demo builds.
- Preserved block-contained text width/alignment/mirroring, authored polyline widths and composed linetype scales through INSERT and PLAN/UCS transforms.
- Canvas2D and WebGL now render compatible SHX shape/text glyphs with authored scale, offset and relative or absolute rotation while retaining a safe marker fallback.

### Fixed

- Corrected block-contained closed polylines, text/INSERT angles, wide polylines and complex dashed lines in transformed DWG views.
- Prevented unused SHX STYLE table records from being reported as missing drawing references.

## 0.6.6 - 2026-07-15

### Added

- Added `fitMode: 'auto' | 'saved-view' | 'extents'` and `viewer.fit(mode)` so applications can choose between a meaningful saved DWG view and complete drawing extents.

### Fixed

- DWG files with valid geometry in widely separated coordinate clusters now open on the meaningful content inside the active saved viewport instead of collapsing the initial view into a tiny dot.

## 0.6.5

### Added

- Added normalized DWG `CadLineType`, `CadLineTypeElement` and `CadSavedView` data, together with public helpers for resolving and expanding CAD line patterns.
- Added `CadViewer.getSourceDocument()` so applications can inspect the parser-owned WCS document while `getDocument()` exposes the transformed render scene.
- Added regression tests for active VPORT/header UCS handling, scene-transform idempotence, closed polyline flags, LTYPE scaling/inheritance, complex markers and pathological pattern limits.

### Changed

- Canvas2D and retained WebGL now render DWG dashed, dotted, BYLAYER and BYBLOCK linetypes with continuous phase across polyline edges.
- Safe planar saved views from the active VPORT or header UCS are applied once to geometry, text, inserts, bounds and interaction coordinates.
- npm prepublish validation now runs the DWG normalization regression suite before package inspection.

### Fixed

- Preserved LibreDWG LTYPE definitions, entity linetype scales and the converter-specific LWPOLYLINE/classic POLYLINE closed flags.
- Tilted or invalid `VIEWDIR` values now keep WCS coordinates and emit a warning instead of applying an unsafe 2D transform.
- Microscopic or corrupt linetype patterns degrade to visible source edges instead of causing unbounded geometry expansion.

## 0.6.4

### Added

- Added the package export `@flyfish-dev/cad-viewer/wasm/dwg-worker.js` for applications that copy runtime assets from the npm package.

### Changed

- DWG worker loading now defaults to a stable page-relative runtime asset, `wasm/dwg-worker.js`, instead of a bundler-generated worker chunk.
- `build:lib`, `build:demo`, `dev` and Cloudflare Pages deployment now build the same DWG worker asset and copy it into the appropriate runtime directory.

### Fixed

- Prevented stale public worker files from overwriting the freshly built package worker during library asset copying.

## 0.6.3

### Added

- Added `dxfEncoding` to `CadLoadOptions` for explicitly decoding legacy DXF files with missing or incorrect `$DWGCODEPAGE` metadata.

### Fixed

- DXF loading is now codepage-aware: it honors explicit encodings, BOMs and `$DWGCODEPAGE`, avoiding the previous lossy ISO-8859-1 fallback for Chinese and other legacy drawings.
- Normalized common CAD text escapes in DXF text entities, including `\U+XXXX`, `%%c`, `%%d`, `%%p` and `\P`.

## 0.6.2

### Changed

- Updated `dwf-viewer` to 0.6.4 to pick up upstream DWF/DWFx bug fixes.
- Kept the existing `CadViewer` DWF/XPS options aligned with the 0.6.4 `DwfViewerOptions` and `LoadOptions` API.

## 0.6.1

### Added

- Exposed `dwfLineWeightMode`, `dwfMinStrokeCssPx`, `dwfMaxOverviewStrokeCssPx`, `dwfMinTextCssPx` and `dwfMinFilledAreaCssPx` so applications can tune `dwf-viewer` 0.6.x CAD overview rendering from `CadViewer` options.

### Changed

- Updated `dwf-viewer` to 0.6.1.
- Aligned package metadata, README and docs with the current DWF path: WebGL-accelerated XPS/DWFx and W2D 2D vector rendering, W3D/HSF 3D rendering, embedded XPS fonts, adaptive line weights and optional WASM raster fallback.

## 0.6.0

### Added

- Integrated the published `dwf-viewer` package as the native DWF/DWFx/XPS rendering path.
- Added `CadNativeRenderableLoader` so complex formats can mount a dedicated DOM/WebGL renderer while staying inside the loader registry.
- Added native DWF options: `dwfWasmUrl`, `dwfPreferWebgl`, `dwfPreferWasm`, `dwfBackground`, `dwfMaxDevicePixelRatio`, `dwfMaxCanvasPixels`, `dwfMaxGpuCacheBytes` and `dwfMaxCachedScenes`.
- Added runtime asset copying and validation for `dwfv-render.wasm` beside `libredwg-web.wasm`.

### Changed

- Replaced the previous DWFx/XPS subset parser with `dwf-viewer` native rendering for DWF 6+ ZIP packages, WHIP/W2D sheets, W3D/HSF eModel content and DWFx/OPC/XPS pages.
- DWF/DWFx/XPS loads now use `DwfLoader.mount()` and a dedicated native host; DWG/DXF continue through `CadDocument` + retained WebGL.
- Package license updated to AGPL-3.0-only due to the integrated DWF renderer.

### Removed

- Removed the old classic-DWF limitation message path.
- Removed the direct `fflate` dependency from this package.

## 0.5.3

### Fixed

- Restored DWG layer/entity color fidelity for files whose visible colors are carried by ACI layer indices. LibreDWG can expose indexed layer colors together with a placeholder numeric `color: 0xffffff`; the viewer now prefers the layer ACI index in that case instead of rendering the drawing monochrome white.
- Preserved DWG entity true-color values even when the numeric RGB value is less than or equal to 255, avoiding accidental ACI interpretation for low RGB values such as `0x0000ff`.
- Added BYBLOCK color inheritance when expanding INSERT/block geometry, so child entities with color index `0` inherit the inserted block reference color.

## 0.5.2

### Fixed

- Removed the huge Vite build warning caused by the upstream LibreDWG package root embedding a `data:application/wasm;base64,...` fallback. The viewer now aliases LibreDWG to the lean ESM wrapper and loads the official runtime glue from `wasmPath` at runtime.
- Prevented Vite from emitting a duplicated LibreDWG `.wasm` asset into the worker chunk. The worker fetches exactly the `libredwg-web.wasm` served from `wasmPath`, validates its magic bytes, and passes it to Emscripten as `wasmBinary`.
- Added a `dist/index.js` compatibility entry during library builds for integrations that still request `/dist/index.js`.
- Added a Vite dev-server compatibility route for `/dist/index.js`, forwarding stale demo pages to `/demo/main.ts` instead of returning 404.
- Changed `npm run preview` to build the demo before starting Vite preview, so a clean checkout can preview without a manual `build:demo` step.

## 0.5.1

### Fixed

- Fixed DWG worker WASM asset resolution when `wasmPath` is relative, so `./wasm` is resolved relative to the page instead of the generated worker chunk.
- Avoided Emscripten streaming-instantiation MIME failures by loading `libredwg-web.wasm` explicitly and passing it as `wasmBinary`.
- Added WebAssembly magic-byte validation with a clear error when a server returns SPA fallback HTML instead of the `.wasm` file.
- Added Cloudflare Pages `_headers` for `application/wasm` and long-lived caching.
- Made `copy:wasm` fail fast if the LibreDWG WASM asset is missing or invalid.

## 0.5.0

### Added

- Retained WebGL renderer with GPU line, triangle and point batches.
- Spatial indexing and viewport culling for smooth zoomed-in navigation on large drawings.
- Canvas overlay for text and images with label density limits.
- `renderer: 'auto' | 'webgl' | 'canvas2d'` viewer option.
- Render stats for backend, visible primitives, culled primitives and estimated GPU memory.

### Changed

- Demo defaults to WebGL-first rendering and reports GPU memory / visible primitive metrics.
- Geometry buffers store local-origin Float32 coordinates and Uint8 colors to reduce memory and improve precision.

## 0.4.0

### Added

- Worker-backed DWG loading: `DwgLoader` now uses a module Web Worker by default in browsers.
- `DwgWorkerClient`, `supportsDwgWorker`, `parseDwgBytes`, `createLibreDwg` exports for advanced integrations.
- `CadLoadProgress`, `onLoadProgress`, `AbortSignal`, `workerTimeoutMs`, `workerUrl`, `workerFactory`, `transferInputBuffer` and `keepRaw` load options.
- Demo loading overlay, progress bar, cancel action and loader mode indicator.

### Changed

- LibreDWG WASM initialization now happens inside the worker when worker mode is available.
- DWG worker results strip raw parser objects by default to reduce memory use and avoid structured clone failures.
- Demo defaults to cancellable worker loading for DWG.

### Fixed

- Clear error guidance when the packaged worker URL cannot be resolved in a browser runtime.
- Reduced risk of detaching caller-owned ArrayBuffers by copying non-File inputs before transfer.

## 0.3.0

- Fixed DWG initialization error: `Cannot read properties of undefined (reading 'createByWasmInstance')`.
- Reworked the demo into a compact, professional CAD-style workspace.
- Added separate UI theme and drawing canvas theme toggles.
- Added adaptive CAD color contrast for dark and light backgrounds.
- Added runtime `viewer.setCanvasOptions(...)` for theme and renderer option changes.
- Fixed CSS package export to support both `@flyfish-dev/cad-viewer/style.css` and `@flyfish-dev/cad-viewer/styles.css`.

## 0.2.0

- Reworked the project into a loader-based CAD viewer.
- Added DXF and DWFx/XPS preview loaders.
- Added Canvas renderer improvements for colors, blocks, hatches, splines and page content.

## 0.1.0

- Initial DWG-focused browser viewer prototype using LibreDWG WebAssembly and Canvas2D.
