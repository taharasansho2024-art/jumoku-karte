// @ts-check
// 手順1-1の技術検証のうち、Nodeで確かめられる部分
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anglesFrom, treeHeight } from '../../spikes/1-1/measure.js';
import { makeSamplePdf, missingCharacters } from '../../spikes/1-1/pdf.js';
import { qrMatrix, readWithLibrary, treeIdFrom, treeUrl } from '../../spikes/1-1/qr.js';
import { PDFDocument, PDFName, decodePDFRawStream } from '../../spikes/1-1/vendor/pdf-lib.js';
import fontkit from '../../spikes/1-1/vendor/fontkit.js';

const fontBytes = new Uint8Array(readFileSync(new URL('../../spikes/1-1/vendor/NotoSansJP-Regular.ttf', import.meta.url)));

/**
 * PDFに埋め込まれた字形が元のフォントと違う文字を返す。
 * 文字の抽出では正常に見えても、描画すると消えていることがあるため、字形どうしを比べる。
 * @param {string} text
 */
async function brokenGlyphs(text) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: true });
  doc.addPage().drawText(text, { font });
  const ids = [...text].map((c) => parseInt(font.encodeText(c).toString().slice(1, -1), 16));
  const saved = await PDFDocument.load(await doc.save());
  const file = saved.context.enumerateIndirectObjects()
    .map(([, o]) => /** @type {any} */ (o).get?.(PDFName.of('FontFile2'))).find(Boolean);
  const embedded = fontkit.create(decodePDFRawStream(saved.context.lookup(file)).decode());
  const source = fontkit.create(fontBytes);
  return [...text].filter((c, i) => ids[i] === 0
    || embedded.getGlyph(ids[i]).path.toSVG() !== source.glyphForCodePoint(c.codePointAt(0)).path.toSVG());
}

test('PDFに埋め込んだ文字が消えない', async () => {
  assert.deepEqual(await brokenGlyphs('樹木点検記録髙﨑𠮷田渡邉邊濵德栁欅楠椨槇㎝②㎡～－ー—¥0123456789ABCabcがぎぐパピプ'), []);
  // 埋め込む量が64KBを超えると、内部の形式が切り替わる。両側を確かめる
  const all = String.fromCodePoint(...fontkit.create(fontBytes).characterSet.filter((/** @type {number} */ c) => c > 0x20));
  const every = (/** @type {number} */ n) => [...all].filter((_, i) => i % n === 0).join('');
  for (const n of [160, 80, 40, 5]) assert.deepEqual(await brokenGlyphs(every(n)), []);
});

test('フォントにない文字と異体字セレクタを、作る前に見つける', () => {
  assert.deepEqual(missingCharacters(fontBytes, '髙﨑 𠮷田 渡邉'), []);
  assert.deepEqual(missingCharacters(fontBytes, '葛\u{E0100}城🌳'), ['\u{E0100}', '🌳']);
});

test('点検記録の分量のPDFができる', async () => {
  const pdf = await PDFDocument.load(await makeSamplePdf({ fontBytes, name: '髙﨑 𠮷田', photos: [] }));
  assert.equal(pdf.getPageCount(), 2);
});

/** @param {boolean[][]} matrix @param {number} scale */
function picture(matrix, scale) {
  const size = (matrix.length + 8) * scale;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (matrix[Math.floor(y / scale) - 4]?.[Math.floor(x / scale) - 4]) data.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 3);
    }
  }
  return /** @type {ImageData} */ ({ data, width: size, height: size });
}

test('作ったQRを読むと、同じ木のIDに戻る', () => {
  const id = '01TEST0000000000000000TREE';
  const matrix = qrMatrix(treeUrl(id));
  assert.equal(treeIdFrom(readWithLibrary(picture(matrix, 4)) ?? ''), id);
  // 泥や傷の代わりに、右下を白く塗りつぶす
  const dirty = matrix.map((row, y) => row.map((v, x) => v && !(x > 26 && y > 26 && x < 36 && y < 36)));
  assert.notDeepEqual(dirty, matrix);
  assert.equal(treeIdFrom(readWithLibrary(picture(dirty, 4)) ?? ''), id);
});

test('関係のないQRは、木のIDとして扱わない', () => {
  assert.equal(treeIdFrom('https://example.com/'), null);
  assert.equal(treeIdFrom('ただの文字'), null);
  assert.equal(treeIdFrom('https://example.com/moved/?tree=abc'), 'abc'); // 引っ越し後も古いラベルが読める
});

const near = (/** @type {number} */ actual, /** @type {number} */ expected, tolerance = 0.01) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≠ ${expected}`);

test('端末の姿勢から角度を出す', () => {
  // [beta, gamma, 見上げ角, 長辺の傾き]
  for (const [beta, gamma, elevation, lean] of [
    [0, 0, -90, 90], // 机に置く：カメラは真下
    [90, 0, 0, 0], // 縦に立てる：カメラは水平
    [120, 0, 30, 30], // 縦に立てて30度見上げる
    [60, 0, -30, 30], // 30度見下ろす
    [0, -90, 0, 90], // 横に立てる：カメラは水平
    [80, 90, 0, 10], // 立てたまま、面の中で10度傾ける
  ]) {
    const a = anglesFrom(beta, gamma);
    near(a.elevation, elevation);
    near(a.lean, lean);
  }
});

test('樹高の計算が手計算と一致する', () => {
  // 10m先、根元0度・梢45度：10×(1−0)＝10m。誤差 10×(2＋1)×π/180＝0.52m
  near(treeHeight(10, 0, 45).height, 10);
  near(treeHeight(10, 0, 45).error, 0.52);
  // 20m先、根元−5度・梢40度：20×(0.8391＋0.0875)＝18.53m
  near(treeHeight(20, -5, 40).height, 18.53);
  // 斜面の上の木（根元も見上げる）：15×(1.1918−0.1763)＝15.23m
  near(treeHeight(15, 10, 50).height, 15.23);
});

test('測れない条件では、値を出さない', () => {
  assert.throws(() => treeHeight(0, 0, 45), RangeError);
  assert.throws(() => treeHeight(NaN, 0, 45), RangeError);
  assert.throws(() => treeHeight(10, 45, 0), RangeError);
  assert.throws(() => treeHeight(1, 0, 85), RangeError);
});
