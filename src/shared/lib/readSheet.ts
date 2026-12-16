import { parseCsvLine } from './download';

/**
 * Reads the first sheet of a CSV or .xlsx file into rows of text. The
 * .xlsx path unzips with the browser's own DecompressionStream, so no
 * dependency is needed.
 */
export async function readSheet(file: File): Promise<string[][]> {
  if (/\.xlsx$/i.test(file.name)) return readXlsx(new Uint8Array(await file.arrayBuffer()));
  const text = await file.text();
  return text
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map(parseCsvLine);
}

interface ZipFile {
  name: string;
  method: number;
  offset: number;
  compressedSize: number;
}

function entries(buf: Uint8Array): ZipFile[] {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let end = buf.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error('Not a valid .xlsx file');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const out: ZipFile[] = [];
  const dec = new TextDecoder();
  for (let i = 0; i < count; i += 1) {
    const method = view.getUint16(at + 10, true);
    const compressedSize = view.getUint32(at + 20, true);
    const nameLen = view.getUint16(at + 28, true);
    const extraLen = view.getUint16(at + 30, true);
    const commentLen = view.getUint16(at + 32, true);
    const offset = view.getUint32(at + 42, true);
    out.push({ name: dec.decode(buf.subarray(at + 46, at + 46 + nameLen)), method, offset, compressedSize });
    at += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

async function extract(buf: Uint8Array, f: ZipFile): Promise<string> {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const start = f.offset + 30 + view.getUint16(f.offset + 26, true) + view.getUint16(f.offset + 28, true);
  const data = buf.slice(start, start + f.compressedSize);
  if (f.method === 0) return new TextDecoder().decode(data);
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(stream).text();
}

function colIndex(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? 'A';
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.codePointAt(0) ?? 65) - 64;
  return n - 1;
}

async function readXlsx(buf: Uint8Array): Promise<string[][]> {
  const files = entries(buf);
  const find = (name: string) => files.find((f) => f.name === name);
  const sheet = find('xl/worksheets/sheet1.xml') ?? files.find((f) => f.name.startsWith('xl/worksheets/sheet'));
  if (!sheet) throw new Error('The workbook has no sheet');
  const parser = new DOMParser();
  const sharedFile = find('xl/sharedStrings.xml');
  const shared = sharedFile
    ? [...parser.parseFromString(await extract(buf, sharedFile), 'application/xml').getElementsByTagName('si')].map((si) => si.textContent)
    : [];
  const doc = parser.parseFromString(await extract(buf, sheet), 'application/xml');
  return [...doc.getElementsByTagName('row')].map((row) => {
    const out: string[] = [];
    for (const c of row.getElementsByTagName('c')) {
      const type = c.getAttribute('t');
      const v = c.getElementsByTagName('v')[0]?.textContent ?? '';
      const value = type === 's' ? (shared[Number(v)] ?? '') : type === 'inlineStr' ? (c.getElementsByTagName('t')[0]?.textContent ?? '') : v;
      out[colIndex(c.getAttribute('r') ?? 'A')] = value;
    }
    return Array.from(out, (x) => (x ?? '').trim());
  });
}
