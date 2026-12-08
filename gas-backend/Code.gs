/**
 * Web App HTTP Entrypoints (doGet & doPost) untuk LMS SULTHAN.
 */
function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) || 'health';
    var res = dispatchAction_(action, { payload: {} });
    return jsonResponse_(res);
  } catch (err) {
    return jsonResponse_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    REQUEST_TABLE_CACHE_ = {};
    var body = {};
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
    var action = (e && e.parameter && e.parameter.action) || body.action || '';
    var isReadOnly = action === 'health' || action === 'auth_preview_accounts' || action === 'bootstrap_data' || action === 'auth_me' || action === 'backup_export';
    if (!isReadOnly) {
      lock.waitLock(25000);
      locked = true;
    }
    var res = dispatchAction_(action, body);
    return jsonResponse_(res);
  } catch (err) {
    return jsonResponse_({ ok: false, error: err && err.message ? err.message : String(err) });
  } finally {
    if (locked) lock.releaseLock();
    REQUEST_TABLE_CACHE_ = {};
  }
}
