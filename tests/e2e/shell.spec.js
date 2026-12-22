// @ts-check
import { test, expect } from '@playwright/test';
import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, serve } from '../../tools/serve.js';

const READY = '圏外用の保存：完了';

test('一度開けば、圏外でも起動する', async ({ context }) => {
  const server = await serve();
  const first = await context.newPage();
  await first.goto(server.url);
  await expect(first.getByText(READY)).toBeVisible();
  await first.close();

  await server.close(); // 通信できない状態を、サーバーを止めて作る
  for (const path of ['', 'index.html', '?from=qr']) {
    const page = await context.newPage();
    await page.goto(server.url + path);
    await expect(page.getByRole('heading', { name: '樹木カルテ' })).toBeVisible();
    await expect(page.getByText(READY)).toBeVisible();
    await expect(page.getByRole('banner')).toHaveCSS('background-color', 'rgb(47, 93, 58)');
    await page.close();
  }
});

test('自分の古いキャッシュだけを消し、試作版や他のアプリのものは残す', async ({ page }) => {
  const server = await serve();
  await page.goto(`${server.url}reference/prototype/manifest.json`);
  await page.evaluate(() => Promise.all(
    ['jumoku-karte-v1', 'other-app-v1', 'jumoku-karte-app-old'].map((name) => caches.open(name)),
  ));
  await page.goto(server.url);
  await expect(page.getByText(READY)).toBeVisible();
  await expect.poll(() => page.evaluate(() => caches.keys())).not.toContain('jumoku-karte-app-old');
  const keys = await page.evaluate(() => caches.keys());
  expect(keys).toEqual(expect.arrayContaining(['jumoku-karte-v1', 'other-app-v1']));
  await server.close();
});

test('新しい版は、使用中には混ざらず、開き直すと切り替わる', async ({ context }, testInfo) => {
  const root = testInfo.outputPath('site');
  for (const path of ['index.html', 'manifest.json', 'sw.js', 'icons', 'src']) {
    await cp(join(ROOT, path), join(root, path), { recursive: true });
  }
  const server = await serve({ root });
  const page = await context.newPage();
  await page.goto(server.url);
  await expect(page.getByText(READY)).toBeVisible();

  const sw = await readFile(join(root, 'sw.js'), 'utf8');
  await writeFile(join(root, 'sw.js'), sw.replace(/VERSION = '.*'/, "VERSION = 'next'"));
  const html = await readFile(join(root, 'index.html'), 'utf8');
  await writeFile(join(root, 'index.html'), html.replace('準備中の画面です', '新しい画面です'));

  await page.reload();
  await expect.poll(() => page.evaluate(async () =>
    !!(await navigator.serviceWorker.getRegistration())?.waiting)).toBe(true);
  await page.reload();
  await expect(page.getByText('準備中の画面です')).toBeVisible();
  await page.close();

  await expect(async () => {
    const reopened = await context.newPage();
    try {
      await reopened.goto(server.url);
      await expect(reopened.getByText('新しい画面です')).toBeVisible({ timeout: 1000 });
      await expect(reopened.getByText('版：next')).toBeVisible({ timeout: 1000 });
    } finally {
      await reopened.close();
    }
  }).toPass({ timeout: 10_000 });
  await server.close();
});
