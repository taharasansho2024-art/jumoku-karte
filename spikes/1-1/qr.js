// @ts-check
import jsQR from './vendor/jsqr.js';
import qrcode from './vendor/qrcode.js';

const APP_URL = 'https://taharasansho2024-art.github.io/jumoku-karte/';

/** @param {string} id 木のID */
export const treeUrl = (id) => `${APP_URL}?tree=${encodeURIComponent(id)}`;

/**
 * ラベルの文字列から木のIDを取り出す。公開先を引っ越しても古いラベルが読めるよう、ドメインは見ない。
 * @param {string} text @returns {string | null}
 */
export function treeIdFrom(text) {
  try {
    return new URL(text).searchParams.get('tree') || null;
  } catch {
    return null;
  }
}

/**
 * @param {string} text
 * @returns {boolean[][]} 黒いマスが true。余白（4マス）は含まない
 */
export function qrMatrix(text) {
  const qr = qrcode(0, 'Q'); // Q：約25%が汚れても読める
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => qr.isDark(y, x)));
}

/** @param {ImageData} image @returns {string | null} */
export function readWithLibrary(image) {
  return jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' })?.data || null;
}

/**
 * ブラウザ標準の読み取り。使えない端末では null を返す。
 * @returns {Promise<((image: ImageData) => Promise<string | null>) | null>}
 */
export async function standardReader() {
  try {
    const Detector = /** @type {any} */ (globalThis).BarcodeDetector;
    if (!(await Detector.getSupportedFormats()).includes('qr_code')) return null;
    const detector = new Detector({ formats: ['qr_code'] });
    return async (image) => (await detector.detect(image))[0]?.rawValue || null;
  } catch {
    return null;
  }
}
