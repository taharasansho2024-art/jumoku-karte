// 手順1-1の通信の検証用。受け取った文字列のハッシュを返すだけで、何も保存しない。
// 本番の受け口（鍵の確認、ドライブへの保存）は手順3-0で作る。
function doPost(e) {
  var reply;
  try {
    var content = JSON.parse(e.postData.contents).content;
    var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, content, Utilities.Charset.UTF_8);
    reply = {
      ok: true,
      sha256: digest.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('')
    };
  } catch (err) {
    reply = { ok: false, error: String(err) };
  }
  return ContentService.createTextOutput(JSON.stringify(reply)).setMimeType(ContentService.MimeType.JSON);
}
