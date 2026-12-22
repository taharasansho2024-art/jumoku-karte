// @ts-check

/**
 * sw.js を登録し、全ファイルが端末に保存されるまで待つ。
 * @returns {Promise<string>} 動いている sw.js の版
 */
export async function prepareOffline() {
  if (!('serviceWorker' in navigator)) throw new Error('このブラウザは対応していません');
  const registration = await navigator.serviceWorker.register('sw.js');
  const first = registration.active ? null : registration.installing;
  await Promise.race([
    navigator.serviceWorker.ready,
    // 初回の保存に失敗すると ready は永久に解決しないので、失敗として知らせる
    new Promise((_, reject) => first?.addEventListener('statechange', () => {
      if (first.state === 'redundant') reject(new Error('ファイルを保存できませんでした'));
    })),
  ]);
  const worker = /** @type {ServiceWorker} */ (registration.active);
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (e) => resolve(e.data);
    worker.postMessage('version', [port2]);
  });
}
