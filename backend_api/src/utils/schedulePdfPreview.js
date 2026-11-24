'use strict';

const { parentPort, workerData } = require('node:worker_threads');
const path = require('node:path');

async function rasterize() {
  const { getDocument, AnnotationMode } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const assets = path.dirname(require.resolve('pdfjs-dist/package.json')).replaceAll('\\', '/');
  const task = getDocument({
    data: new Uint8Array(workerData.bytes), stopAtErrors: true, verbosity: 0, useSystemFonts: false,
    maxImageSize: 12_000_000, canvasMaxAreaInBytes: 48_000_000, enableXfa: false,
    standardFontDataUrl: `${assets}/standard_fonts/`, cMapUrl: `${assets}/cmaps/`,
    cMapPacked: true, wasmUrl: `${assets}/wasm/`, useWorkerFetch: false,
  });
  try {
    const pdf = await task.promise;
    if (pdf.numPages < 1 || pdf.numPages > workerData.maxPages) return { code: 'SCHEDULE_AI_TOO_MANY_PAGES' };
    const images = [];
    for (let index = 1; index <= pdf.numPages; index++) {
      const page = await pdf.getPage(index);
      const content = await page.getTextContent();
      const text = content.items.map(({ str }) => str || '').join(' ').normalize('NFKC');
      // No se envían capas de texto, metadatos ni anotaciones. Las páginas con
      // identificadores visibles detectados se rechazan para que se recorten localmente.
      if (/(?:\bCIF\b|c[eé]dula\b|pasaporte\b|identity number\b|(?:\d[ -]?){8,}|[\w.+-]+@[\w.-]+\.[a-z]{2,})/iu.test(text)) {
        return { code: 'SCHEDULE_AI_PRIVATE_CONTENT' };
      }
      const original = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: 2000 / Math.max(original.width, original.height) });
      const width = Math.ceil(viewport.width);
      const height = Math.ceil(viewport.height);
      if (width < 1 || height < 1 || width * height > 4_010_000) return { code: 'SCHEDULE_AI_INVALID_FILE' };
      const target = pdf.canvasFactory.create(width, height);
      try {
        await page.render({ canvasContext: target.context, canvas: target.canvas, viewport, annotationMode: AnnotationMode.DISABLE }).promise;
        images.push(target.canvas.toBuffer('image/jpeg', 84));
      } finally {
        pdf.canvasFactory.destroy(target);
        page.cleanup();
      }
    }
    return { images };
  } finally {
    await task.destroy();
  }
}

rasterize().then(
  (result) => parentPort.postMessage(result),
  () => parentPort.postMessage({ code: 'SCHEDULE_AI_INVALID_FILE' }),
);
