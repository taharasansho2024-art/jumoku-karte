// @ts-check
// 樹高・傾斜の計算。画面にもセンサーにも触れない。
const RAD = Math.PI / 180;

/**
 * 端末の姿勢（deviceorientation の beta・gamma）から、必要な2つの角度を出す。
 * beta・gamma は端末を立てると値が飛ぶので、そのまま使わず「真上」の向きに直してから求める。
 * @param {number} beta @param {number} gamma 単位は度
 * @returns {{ elevation: number, lean: number }}
 *   elevation：背面カメラの見上げ角（水平0、真上90、真下-90）
 *   lean：端末の長辺が鉛直から何度傾いているか（0〜90）
 */
export function anglesFrom(beta, gamma) {
  const b = beta * RAD;
  const g = gamma * RAD;
  const upY = Math.sin(b);
  const upZ = Math.cos(b) * Math.cos(g);
  const clamp = (/** @type {number} */ v) => Math.min(1, Math.max(-1, v));
  return {
    elevation: Math.asin(clamp(-upZ)) / RAD,
    lean: Math.acos(clamp(Math.abs(upY))) / RAD,
  };
}

/**
 * 樹高 ＝ 水平距離 ×（tan 梢の角 − tan 根元の角）
 * @param {number} distance 木までの水平距離（m）
 * @param {number} base 根元の見上げ角（度。見下ろすときは負）
 * @param {number} top 梢の見上げ角（度）
 * @returns {{ height: number, error: number }} error：両方の角度が1度ずつ悪い方にずれたときの誤差（m）
 */
export function treeHeight(distance, base, top) {
  if (!(distance > 0)) throw new RangeError('距離を入れてください');
  if (!(top > base)) throw new RangeError('梢の角度が根元より低くなっています');
  if (Math.abs(top) > 80 || Math.abs(base) > 80) throw new RangeError('木に近すぎます。離れて測ってください');
  const perDegree = (/** @type {number} */ a) => (distance / Math.cos(a * RAD) ** 2) * RAD;
  return {
    height: distance * (Math.tan(top * RAD) - Math.tan(base * RAD)),
    error: perDegree(top) + perDegree(base),
  };
}
