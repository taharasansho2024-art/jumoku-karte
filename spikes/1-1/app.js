// @ts-check
import { roundTrip } from './gas.js';
import { anglesFrom, treeHeight } from './measure.js';
import { makeSamplePdf, missingCharacters } from './pdf.js';
import { qrMatrix, readWithLibrary, standardReader, treeIdFrom, treeUrl } from './qr.js';

const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
const message = (/** @type {unknown} */ e) => (e instanceof Error ? e.message : String(e));

/** 結果を画面と、コピー用の一覧の両方に出す @param {string} id @param {string} text */
function report(id, text) {
  $(id).textContent = text;
  $('log').textContent += `[${id}] ${text}\n`;
}

$('log').textContent = `${navigator.userAgent}\n`;
$('log-copy').onclick = () => navigator.clipboard.writeText($('log').textContent)
  .then(() => { $('log-copy').textContent = 'コピーしました'; }, () => getSelection()?.selectAllChildren($('log')));

// ---- 1. PDF ----

/** @type {Uint8Array} */
let fontBytes;

/** 写真の代わり。圧縮が効きすぎないよう、ざらつきを付ける @param {number} n */
async function samplePhoto(n) {
  const canvas = new OffscreenCanvas(1600, 1200);
  const c = /** @type {OffscreenCanvasRenderingContext2D} */ (canvas.getContext('2d'));
  const image = c.createImageData(1600, 1200);
  for (let i = 0; i < image.data.length; i += 4) {
    const noise = Math.random() * 24;
    image.data.set([70 + noise + n * 4, 110 + noise, 60 + noise, 255], i);
  }
  c.putImageData(image, 0, 0);
  c.fillStyle = '#fff';
  c.font = '160px sans-serif';
  c.fillText(`${n + 1}`, 700, 650);
  return new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 })).arrayBuffer());
}

$('pdf-make').onclick = async () => {
  $('pdf-make').disabled = true;
  $('pdf-actions').hidden = true;
  try {
    const name = $('pdf-name').value;
    const missing = missingCharacters(fontBytes, name);
    if (missing.length) throw new Error(`フォントにない文字：${missing.join(' ')}`);
    $('pdf-result').textContent = '写真を用意しています…';
    const photos = [];
    for (let i = 0; i < 20; i++) photos.push(await samplePhoto(i));
    $('pdf-result').textContent = 'PDFを作っています…';
    await new Promise((done) => setTimeout(done, 50)); // 文言を画面に出してから始める
    const started = performance.now();
    const pdf = await makeSamplePdf({ fontBytes, name, photos });
    const ms = Math.round(performance.now() - started);
    const file = new File([/** @type {BlobPart} */ (pdf)], 'test.pdf', { type: 'application/pdf' });
    URL.revokeObjectURL($('pdf-open').href);
    $('pdf-open').href = URL.createObjectURL(file);
    // 作り終えてから自動で共有を開くと、「押した直後」と見なされる時間を過ぎて拒否されることがある
    $('pdf-share').onclick = () => navigator.share({ files: [file] }).then(
      () => report('pdf-result', '共有できました'),
      (e) => report('pdf-result', `共有：${e.name}`),
    );
    $('pdf-share').hidden = !navigator.canShare?.({ files: [file] });
    $('pdf-actions').hidden = false;
    report('pdf-result', `作成 ${ms}ms、${(pdf.length / 1e6).toFixed(1)}MB、${navigator.onLine ? '通信あり' : '圏外'}、共有${$('pdf-share').hidden ? '不可' : '可'}`);
  } catch (e) {
    report('pdf-result', `失敗：${message(e)}`);
  }
  $('pdf-make').disabled = false;
};

// ---- カメラ ----

/** @type {MediaStream | null} */
let stream = null;

function closeFinder() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  $('finder').hidden = true;
}
$('finder-close').onclick = closeFinder;
document.addEventListener('visibilitychange', () => { if (document.hidden) closeFinder(); });

/** @param {string} [label] 決定ボタンの文字 @param {() => void} [action] */
async function openFinder(label, action) {
  stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  $('live').textContent = '';
  $('finder-action').hidden = !label;
  $('finder-action').textContent = label ?? '';
  $('finder-action').onclick = () => { action?.(); closeFinder(); };
  $('finder').hidden = false;
  $('video').srcObject = stream;
  await $('video').play();
}

// ---- 2. QR ----

const matrix = qrMatrix(treeUrl('01TEST0000000000000000TREE'));
{
  const scale = 8;
  const size = (matrix.length + 8) * scale;
  $('qr-sample').width = $('qr-sample').height = size;
  const c = $('qr-sample').getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, size, size);
  c.fillStyle = '#000';
  matrix.forEach((row, y) => row.forEach((dark, x) => dark && c.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale)));
}

/** 標準の機能とライブラリを同じ画像で試し、読めるまでの時間を比べる */
$('qr-start').onclick = async () => {
  try {
    const standard = await standardReader();
    await openFinder();
    const started = performance.now();
    const canvas = document.createElement('canvas');
    const c = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { willReadFrequently: true }));
    /** @type {Record<string, string>} */
    const found = {};
    const readers = { ライブラリ: async (/** @type {ImageData} */ i) => readWithLibrary(i), ...(standard && { 標準: standard }) };
    // 片方だけ読めないときに終わらなくなるので、先に読めた方から5秒で打ち切る
    let deadline = Infinity;
    while (stream && performance.now() < deadline && Object.keys(found).length < Object.keys(readers).length) {
      canvas.width = $('video').videoWidth;
      canvas.height = $('video').videoHeight;
      c.drawImage($('video'), 0, 0);
      const image = c.getImageData(0, 0, canvas.width, canvas.height);
      for (const [name, read] of Object.entries(readers)) {
        if (found[name]) continue;
        const t = performance.now();
        const text = await read(image).catch((e) => { found[name] = `エラー ${message(e)}`; return null; });
        if (!text) continue;
        const now = performance.now();
        found[name] = `${treeIdFrom(text) ?? '木のQRではない'}（${Math.round(now - started)}msで検出、1枚${Math.round(now - t)}ms）`;
        deadline = Math.min(deadline, now + 5000);
      }
      $('live').textContent = Object.keys(found).join('・') || 'QRを映してください';
      await new Promise((done) => requestAnimationFrame(done));
    }
    closeFinder();
    const line = (/** @type {string} */ n) => `${n}：${found[n] ?? '読めず'}`;
    report('qr-result', `${line('ライブラリ')} ／ ${standard ? line('標準') : '標準：この端末では使えない'}`);
  } catch (e) {
    closeFinder();
    report('qr-result', `失敗：${message(e)}`);
  }
};

// ---- 3. 樹高・傾斜 ----

/** 手ぶれをならすため、直近0.5秒の平均を使う @type {{ at: number, elevation: number, lean: number }[]} */
let samples = [];
const average = (/** @type {'elevation' | 'lean'} */ key) => samples.reduce((sum, s) => sum + s[key], 0) / samples.length;

$('tilt-start').onclick = () => {
  $('tilt-start').disabled = true;
  $('sensor').textContent = 'センサーを待っています…';
  const timer = setTimeout(() => report('sensor', '傾きセンサーが使えません（手入力にする）'), 3000);
  addEventListener('deviceorientation', (e) => {
    if (e.beta === null || e.gamma === null) return;
    clearTimeout(timer);
    const at = performance.now();
    samples = [...samples.filter((s) => at - s.at < 500), { at, ...anglesFrom(e.beta, e.gamma) }];
    $('sensor').textContent = `見上げ角 ${average('elevation').toFixed(1)}°、長辺の傾き ${average('lean').toFixed(1)}°`;
    if (stream) $('live').textContent = `${average('elevation').toFixed(1)}°`;
    for (const id of ['set-base', 'set-top', 'set-lean']) $(id).disabled = false;
  });
};

/** @type {{ base?: number, top?: number }} */
const angles = {};
/** @param {'base' | 'top'} key @param {string} name */
const aim = (key, name) => async () => {
  try {
    await openFinder(`${name}に合わせた`, () => {
      angles[key] = average('elevation');
      showHeight();
    });
  } catch (e) {
    closeFinder();
    report('height-result', `失敗：${message(e)}`);
  }
};
$('set-base').onclick = aim('base', '根元');
$('set-top').onclick = aim('top', '梢');
$('distance').onchange = () => showHeight();

function showHeight() {
  const { base, top } = angles;
  if (base === undefined || top === undefined) {
    $('height-result').textContent = base === undefined ? '次に根元を測ってください' : '次に梢を測ってください';
    return;
  }
  const detail = `距離${$('distance').value}m、根元${base.toFixed(1)}°、梢${top.toFixed(1)}°`;
  try {
    const { height, error } = treeHeight(Number($('distance').value), base, top);
    report('height-result', `樹高 約${height.toFixed(1)}m（角度が1°ずれると±${error.toFixed(1)}m）、${detail}`);
  } catch (e) {
    report('height-result', `${message(e)}、${detail}`);
  }
}
$('set-lean').onclick = () => report('lean-result', `傾斜 約${average('lean').toFixed(1)}°`);

// ---- 4. GAS ----

$('gas-send').onclick = async () => {
  $('gas-send').disabled = true;
  // 写真1枚分：1600pxのJPEG（約0.75MB）をbase64にした大きさ
  const cases = { 日本語の短い文: '髙﨑 𠮷田 ケヤキ㎝', 写真1枚分: 'A1b2'.repeat(250_000) };
  for (const [name, content] of Object.entries(cases)) {
    try {
      $('gas-result').textContent = `${name}を送っています…`;
      const { ms, bytes } = await roundTrip($('gas-url').value.trim(), content);
      report('gas-result', `${name}：一致（${ms}ms、${(bytes / 1e6).toFixed(2)}MB）`);
    } catch (e) {
      report('gas-result', `${name}：失敗（${message(e)}）`);
      break;
    }
  }
  $('gas-send').disabled = false;
};

// ---- 準備 ----

try {
  const started = performance.now();
  const response = await fetch('vendor/NotoSansJP-Regular.ttf');
  if (!response.ok) throw new Error(`フォントを読み込めません（${response.status}）`);
  fontBytes = new Uint8Array(await response.arrayBuffer());
  $('pdf-make').disabled = false;
  report('ready', `準備完了（フォント ${(fontBytes.length / 1e6).toFixed(1)}MB、${Math.round(performance.now() - started)}ms）`);
} catch (e) {
  report('ready', `準備に失敗：${message(e)}`);
}
