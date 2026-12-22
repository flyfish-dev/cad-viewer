import { CadViewer as BrowserViewer, DwgLoader, readInputBytes, supportsDwgWorker, type CadViewerOptions } from '../src';
export * from '../src';

// Only the local preview build uses this entry. Keep standard web viewers on
// the Worker path and never reparse an input if a Worker has failed.
export class CadViewer extends BrowserViewer {
  constructor(options: CadViewerOptions = {}) {
    super(options);
    if (!supportsDwgWorker()) registerLocalDwgLoader(this);
  }
}

function registerLocalDwgLoader(viewer: BrowserViewer) {
  const detector = new DwgLoader();
  viewer.registerLoader({
    id: detector.id, label: detector.label, formats: detector.formats,
    accepts: detector.accepts.bind(detector),
    async load(input, options = {}) {
      const { parseDwgBytes } = await import('../src/loaders/dwg/DwgParser');
      const bytes = await readInputBytes(input);
      options.signal?.throwIfAborted();
      const result = await parseDwgBytes(bytes, {
        ...options,
        sourceName: input.fileName ?? input.file?.name,
        onProgress: progress => {
          if (!options.signal?.aborted) options.onProgress?.(progress);
        }
      });
      options.signal?.throwIfAborted();
      result.document.metadata.loaderMode = 'main';
      return result;
    }
  });
}
