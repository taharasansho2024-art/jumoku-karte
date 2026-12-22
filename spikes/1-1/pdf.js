// @ts-check
import { PDFDocument, rgb } from './vendor/pdf-lib.js';
import fontkit from './vendor/fontkit.js';
import { qrMatrix, treeUrl } from './qr.js';

const MM = 72 / 25.4;
const A4 = /** @type {[number, number]} */ ([210 * MM, 297 * MM]);

/**
 * フォントにない文字を返す。ない文字は、エラーにならず四角（豆腐）で印字されるため、作る前に調べる。
 * 異体字セレクタ（見えない文字）も、ここで「ない文字」として見つかる。
 * @param {Uint8Array} fontBytes @param {string} text @returns {string[]}
 */
export function missingCharacters(fontBytes, text) {
  const font = fontkit.create(fontBytes);
  return [...new Set(text)].filter((c) => !font.hasGlyphForCodePoint(/** @type {number} */ (c.codePointAt(0))));
}

/**
 * 点検記録の分量をまねた試し刷り。1枚目：表、2枚目：QRラベル、3枚目以降：写真2枚ずつ。内容はすべて架空。
 * @param {{ fontBytes: Uint8Array, name: string, photos: Uint8Array[] }} input
 * @returns {Promise<Uint8Array>}
 */
export async function makeSamplePdf({ fontBytes, name, photos }) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: true });

  const table = doc.addPage(A4);
  const write = (/** @type {string} */ text, /** @type {number} */ x, /** @type {number} */ y, size = 10) =>
    table.drawText(text, { x: x * MM, y: (297 - y) * MM, size, font });
  write('樹木点検記録（試し刷り・架空のデータ）', 20, 25, 16);
  write(`宛名：${name} 様　　点検日：2026年12月22日`, 20, 35);
  ['番号', '樹種', '樹高', '幹周', '所見'].forEach((h, i) => write(h, [20, 38, 68, 88, 110][i], 47));
  const species = ['ケヤキ', 'ソメイヨシノ', '楠', '欅', 'イチョウ', '椨', '椨', 'スダジイ', '榎', '槇'];
  species.forEach((s, i) => {
    const y = 55 + i * 8;
    table.drawLine({ start: { x: 20 * MM, y: (297 - y + 5) * MM }, end: { x: 190 * MM, y: (297 - y + 5) * MM }, thickness: 0.4 });
    [`K-${String(i + 1).padStart(3, '0')}`, s, `${8 + i}.5m`, `${120 + i * 15}㎝`, '幹に腐朽。大枝に枯れ、樹皮の剥離あり']
      .forEach((v, c) => write(v, [20, 38, 68, 88, 110][c], y));
  });

  const labels = doc.addPage(A4);
  const matrix = qrMatrix(treeUrl('01TEST0000000000000000TREE'));
  [15, 20, 30, 50].forEach((size, i) => {
    const cell = (size * MM) / matrix.length;
    const left = 25 * MM;
    const top = (297 - [40, 75, 115, 165][i]) * MM;
    labels.drawText(`一辺 ${size}mm`, { x: left, y: top + 5 * MM, size: 10, font });
    matrix.forEach((row, y) => row.forEach((dark, x) => dark
      && labels.drawRectangle({ x: left + x * cell, y: top - (y + 1) * cell, width: cell, height: cell, color: rgb(0, 0, 0) })));
  });

  for (let i = 0; i < photos.length; i += 2) {
    const page = doc.addPage(A4);
    for (const [row, bytes] of photos.slice(i, i + 2).entries()) {
      const image = await doc.embedJpg(bytes);
      const y = row ? 25 : 155;
      page.drawImage(image, { x: 25 * MM, y: y * MM, width: 160 * MM, height: 120 * MM });
      page.drawText(`写真${i + row + 1}　全景`, { x: 25 * MM, y: (y - 6) * MM, size: 10, font });
    }
  }
  return doc.save();
}
