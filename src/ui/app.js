// @ts-check
import { prepareOffline } from './offline.js';

const status = /** @type {HTMLElement} */ (document.getElementById('offline-status'));
const version = /** @type {HTMLElement} */ (document.getElementById('app-version'));

try {
  version.textContent = `版：${await prepareOffline()}`;
  status.textContent = '圏外用の保存：完了';
} catch (e) {
  status.textContent = `圏外用の保存：失敗（${e instanceof Error ? e.message : e}）`;
}
