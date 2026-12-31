/**
 * Text z PDF v prohlížeči (docs/soukromi.md, „Elektronická účtenka") — soubor se nikam neposílá.
 * pdf.js i jeho worker se načítají až při výběru souboru a servírují se z vlastního webu
 * (angular.json, asset `pdfjs/`), ne z CDN. „legacy" sestavení kvůli starším prohlížečům.
 */
const WORKER_SRC = '/pdfjs/pdf.worker.min.mjs';

export const PDF_MAX_BYTES = 5 * 1024 * 1024;
const PDF_MAX_PAGES = 20;

/** Kus textu s polohou; `y` roste zdola nahoru jako v PDF, `right` je pravý okraj. */
export interface PdfTextItem {
  page: number;
  x: number;
  y: number;
  right: number;
  text: string;
}

export type PdfReadProblem = 'tooLarge' | 'password' | 'damaged' | 'noText';

export class PdfReadError extends Error {
  constructor(readonly problem: PdfReadProblem) {
    super(problem);
  }
}

type PdfModule = typeof import('pdfjs-dist/legacy/build/pdf.mjs');
interface Reader {
  pdfjs: PdfModule;
  worker: InstanceType<PdfModule['PDFWorker']>;
}
let reader: Promise<Reader> | null = null;

/**
 * Knihovna i s běžícím workerem, jednou na celou stránku. Volá se už při otevření formuláře, ať
 * čtení funguje i po výpadku připojení. Neúspěch se nepamatuje — další pokus ji načte znovu.
 */
export function loadPdfReader(): Promise<Reader> {
  reader ??= startReader().catch((err: unknown) => {
    reader = null;
    throw err;
  });
  return reader;
}

async function startReader(): Promise<Reader> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = WORKER_SRC;
  const worker = new pdfjs.PDFWorker();
  await worker.promise;
  return { pdfjs, worker };
}

export async function readPdfText(data: Uint8Array): Promise<PdfTextItem[]> {
  if (data.byteLength > PDF_MAX_BYTES) throw new PdfReadError('tooLarge');
  // Chyba načtení čtečky projde ven — není to vada souboru.
  const { pdfjs, worker } = await loadPdfReader();
  const task = pdfjs.getDocument({ data, worker });
  try {
    const document = await task.promise;
    if (document.numPages > PDF_MAX_PAGES) throw new PdfReadError('tooLarge');
    const items: PdfTextItem[] = [];
    for (let page = 1; page <= document.numPages; page++) {
      const content = await (await document.getPage(page)).getTextContent();
      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const [x, y] = [item.transform[4] as number, item.transform[5] as number];
        items.push({ page, x, y, right: x + item.width, text: item.str.trim() });
      }
    }
    if (items.length === 0) throw new PdfReadError('noText');
    return items;
  } catch (err) {
    if (err instanceof PdfReadError) throw err;
    const name = err instanceof Error ? err.name : '';
    throw new PdfReadError(name === 'PasswordException' ? 'password' : 'damaged');
  } finally {
    await task.destroy();
  }
}

/**
 * Klíč idempotence z otisku souboru: tentýž doklad načtený znovu otevře původní účtenku.
 * Otisk celého souboru, ne čísla dokladu — to by šlo z klíče uhodnout.
 */
export async function fileUploadId(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data)).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x80; // UUID verze 8 (vlastní obsah)
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
