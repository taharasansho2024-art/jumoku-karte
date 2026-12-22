// @ts-check

/** @param {string} text @returns {Promise<string>} 16進のSHA-256 */
export async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * GASのウェブアプリに送り、届いた内容が送った内容と同じかを確かめる。
 * @param {string} url @param {string} content
 * @returns {Promise<{ ms: number, bytes: number }>}
 */
export async function roundTrip(url, content) {
  const body = JSON.stringify({ content });
  const started = performance.now();
  const response = await fetch(url, {
    method: 'POST',
    // application/json にすると事前確認（プリフライト）が起き、GASは応答できない
    headers: { 'content-type': 'text/plain;charset=utf-8' },
    body,
    credentials: 'omit',
    signal: AbortSignal.timeout(120_000),
  });
  const text = await response.text();
  let reply;
  try {
    reply = JSON.parse(text);
  } catch {
    // GASは、スクリプトの失敗や権限の不足もHTMLのページで返す（状態コードでは区別できない）
    throw new Error('GASから、結果ではなくHTMLのページが返りました。公開の設定とURLを確かめてください');
  }
  if (!reply.ok) throw new Error(`GAS側のエラー：${reply.error}`);
  if (reply.sha256 !== await sha256(content)) throw new Error('届いた内容が、送った内容と違います');
  return { ms: Math.round(performance.now() - started), bytes: new TextEncoder().encode(body).length };
}
