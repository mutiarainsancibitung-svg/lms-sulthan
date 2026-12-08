/**
 * Konfigurasi LMS SULTHAN Backend (Google Apps Script).
 * Isi Script Properties di Project Settings -> Script Properties:
 * - SPREADSHEET_ID: ID Google Sheet database (opsional jika Apps Script bound ke Spreadsheet)
 * - ROOT_DRIVE_FOLDER_ID: ID Folder Google Drive penyimpanan file tugas & materi
 * - TOKEN_SECRET: String acak panjang untuk menandatangani token sesi login
 */
var LMS_CONFIG = {
  TIMEZONE: 'Asia/Jakarta',
  MAX_UPLOAD_BYTES: 20 * 1024 * 1024,
  TOKEN_TTL_MS: 7 * 24 * 60 * 60 * 1000
};

function getProp_(key, fallback) {
  var props = PropertiesService.getScriptProperties();
  var val = props.getProperty(key);
  return val || fallback || '';
}

function getSpreadsheet_() {
  var ssId = getProp_('SPREADSHEET_ID', '');
  if (ssId) {
    return SpreadsheetApp.openById(ssId);
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  throw new Error('SPREADSHEET_ID belum diatur di Script Properties dan script tidak terhubung ke Spreadsheet.');
}

function getTokenSecret_() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('TOKEN_SECRET');
  if (!secret) {
    secret = Utilities.getUuid() + '-' + Utilities.getUuid();
    props.setProperty('TOKEN_SECRET', secret);
  }
  return secret;
}

/**
 * Jalankan fungsi ini satu kali dari editor Apps Script untuk menyimpan konfigurasi awal.
 */
function setupProperties(spreadsheetId, rootDriveFolderId) {
  var props = PropertiesService.getScriptProperties();
  if (spreadsheetId) props.setProperty('SPREADSHEET_ID', spreadsheetId);
  if (rootDriveFolderId) props.setProperty('ROOT_DRIVE_FOLDER_ID', rootDriveFolderId);
  getTokenSecret_();
  ensureAllSheets_();
  Logger.log('Konfigurasi LMS SULTHAN berhasil disimpan dan sheet diverifikasi.');
}
