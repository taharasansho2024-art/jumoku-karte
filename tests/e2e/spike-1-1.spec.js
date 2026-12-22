// @ts-check
// 手順1-1の検証ページ。カメラとセンサーは偽物なので、実機での確認の代わりにはならない。
import { test, expect, chromium, devices } from '@playwright/test';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { serve } from '../../tools/serve.js';
import { qrMatrix, treeUrl } from '../../spikes/1-1/qr.js';

const PAGE = 'spikes/1-1/';

/** @type {Awaited<ReturnType<typeof serve>>} */
let server;
test.beforeEach(async () => { server = await serve(); });
test.afterEach(() => server.close());

test('通信できなくても、写真20枚の日本語PDFが作れる', async ({ page, context }) => {
  await page.goto(`${server.url}${PAGE}index.html`);
  await expect(page.locator('#ready')).toContainText('準備完了');
  await context.setOffline(true);
  await page.getByRole('button', { name: 'PDFを作る' }).click();
  await expect(page.locator('#pdf-result')).toContainText('圏外', { timeout: 25_000 });
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: '端末に保存' }).click();
  const pdf = await readFile(await (await download).path());
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');

  await page.getByLabel('試す宛名').fill('葛\u{E0100}城🌳');
  await page.getByRole('button', { name: 'PDFを作る' }).click();
  await expect(page.locator('#pdf-result')).toContainText('フォントにない文字');
});

test('カメラに映ったQRを読む', async () => {
  // QRだけが映った動画を作り、偽のカメラに流す
  const matrix = qrMatrix(treeUrl('01TEST0000000000000000TREE'));
  const [width, height, scale] = [640, 480, 6];
  const luma = Buffer.alloc(width * height, 235);
  const left = Math.floor((width - matrix.length * scale) / 2);
  const top = Math.floor((height - matrix.length * scale) / 2);
  matrix.forEach((row, y) => row.forEach((dark, x) => {
    if (dark) for (let i = 0; i < scale; i++) luma.fill(16, (top + y * scale + i) * width + left + x * scale, (top + y * scale + i) * width + left + (x + 1) * scale);
  }));
  // Chromiumは日本語を含むパスの動画を開けないので、テストの出力先は使わない
  const folder = await mkdtemp(join(tmpdir(), 'qr-'));
  const video = join(folder, 'qr.y4m');
  await writeFile(video, Buffer.concat([
    Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\nFRAME\n`), luma, Buffer.alloc((width * height) / 2, 128),
  ]));
  const browser = await chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video}`],
  });
  try {
    const page = await (await browser.newContext(devices['Pixel 7'])).newPage();
    await page.goto(`${server.url}${PAGE}index.html`);
    await page.getByRole('button', { name: 'カメラで読む' }).click();
    await expect(page.locator('#qr-result')).toContainText('ライブラリ：01TEST0000000000000000TREE', { timeout: 15_000 });
    await expect(page.locator('#finder')).toBeHidden();
  } finally {
    await browser.close();
    await rm(folder, { recursive: true });
  }
});

test('傾きから樹高と傾斜を出す', async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  try {
    const page = await (await browser.newContext(devices['Pixel 7'])).newPage();
    await page.goto(`${server.url}${PAGE}index.html`);
    await page.getByRole('button', { name: '測り始める' }).click();
    /** 0.6秒続けて送り、前の角度を平均から追い出す @param {number} beta */
    const tilt = (beta) => page.evaluate(async (b) => {
      for (let i = 0; i < 13; i++) {
        dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: b, gamma: 0 }));
        await new Promise((done) => setTimeout(done, 50));
      }
    }, beta);
    for (const [name, beta] of /** @type {[string, number][]} */ ([['根元', 90], ['梢', 135]])) {
      await tilt(beta);
      await page.getByRole('button', { name: `${name}を測る` }).click();
      await page.locator('#finder').getByRole('button', { name: `${name}に合わせた` }).click();
    }
    await expect(page.locator('#height-result')).toContainText('樹高 約10.0m');
    await tilt(85);
    await page.getByRole('button', { name: '幹に沿わせた' }).click();
    await expect(page.locator('#lean-result')).toContainText('傾斜 約5.0°');
  } finally {
    await browser.close();
  }
});

test('GASへ、事前確認を起こさずに送って結果を読める', async ({ page }) => {
  // GASの動きをまねる：POSTに302を返し、別ドメインで結果を配る。事前確認（OPTIONS）には応じない
  const source = await readFile(new URL('../../spikes/1-1/gas/Code.gs', import.meta.url), 'utf8');
  const gas = vm.createContext({
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (/** @type {string} */ text) => ({ setMimeType: () => text }),
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 1 },
      Charset: { UTF_8: 1 },
      // 本物と同じく、符号付きのバイトの配列を返す
      computeDigest: (/** @type {number} */ _, /** @type {string} */ text) => [...new Int8Array(createHash('sha256').update(text).digest())],
    },
  });
  vm.runInContext(source, gas);
  /** @type {string[]} */
  const methods = [];
  let output = '';
  let broken = false;
  const mock = createServer(async (req, res) => {
    methods.push(req.method ?? '');
    if (req.method === 'POST') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      output = gas.doPost({ postData: { contents: Buffer.concat(chunks).toString() } });
      res.writeHead(302, { location: '/result', 'access-control-allow-origin': '*' }).end();
    } else if (req.method === 'GET') {
      res.writeHead(200, { 'access-control-allow-origin': '*' }).end(broken ? '<!doctype html><p>エラー' : output);
    } else {
      res.writeHead(405).end();
    }
  });
  await new Promise((done) => mock.listen(0, '127.0.0.1', () => done(undefined)));
  try {
    const { port } = /** @type {import('node:net').AddressInfo} */ (mock.address());
    await page.goto(`${server.url}${PAGE}index.html`);
    await page.getByLabel('ウェブアプリのURL').fill(`http://127.0.0.1:${port}/exec`);
    await page.getByRole('button', { name: '送って確かめる' }).click();
    await expect(page.locator('#gas-result')).toContainText('写真1枚分：一致');
    await expect(page.locator('#log')).toContainText('日本語の短い文：一致');
    expect(methods).toEqual(['POST', 'GET', 'POST', 'GET']);

    broken = true;
    await page.getByRole('button', { name: '送って確かめる' }).click();
    await expect(page.locator('#gas-result')).toContainText('HTMLのページが返りました');
  } finally {
    mock.close();
    mock.closeAllConnections();
  }
});
