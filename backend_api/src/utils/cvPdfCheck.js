'use strict';

const { parentPort, workerData } = require('node:worker_threads');

async function check() {
  const bytes = Buffer.from(workerData);
  const trailer = /startxref\s+(\d+)\s+%%EOF[\t\r\n ]*$/.exec(bytes.subarray(-1024).toString('latin1'));
  const offset = Number(trailer?.[1]);
  if (!Number.isSafeInteger(offset) || offset < 9 || offset >= bytes.length ||
      !/^(?:xref\s|\d+\s+\d+\s+obj\b)/.test(bytes.subarray(offset, offset + 80).toString('latin1'))) return false;
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({ data: new Uint8Array(bytes), stopAtErrors: true, verbosity: 0, useSystemFonts: false });
  try {
    const pdf = await task.promise;
    if (pdf.numPages < 1 || pdf.numPages > 100) return false;
    for (let page = 1; page <= pdf.numPages; page++) {
      await pdf.getPage(page);
    }
    return true;
  } finally {
    await task.destroy();
  }
}

check().then((valid) => parentPort.postMessage(valid), () => parentPort.postMessage(false));
