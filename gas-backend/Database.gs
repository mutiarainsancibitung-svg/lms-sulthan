/**
 * Schema lengkap 17 tabel LMS SULTHAN di Google Sheets + helper baca/tulis batch.
 */
var TABLE_SCHEMAS = {
  settings: ['key', 'value'],
  users: ['id', 'username', 'password_hash', 'initial_password', 'name', 'email', 'student_no', 'role', 'is_active', 'created_at', 'auth_v2_hash', 'verification_status', 'created_by'],
  classes: ['id', 'teacher_id', 'name', 'code', 'description', 'theme_color', 'logo_url', 'background_url', 'created_at'],
  class_teachers: ['class_id', 'teacher_id', 'assigned_at'],
  class_members: ['class_id', 'student_id', 'joined_at'],
  announcements: ['id', 'teacher_id', 'title', 'body', 'link', 'created_at'],
  announcement_classes: ['announcement_id', 'class_id'],
  materials: ['id', 'teacher_id', 'title', 'description', 'url', 'created_at', 'material_type', 'drive_file_id', 'file_name', 'file_mime', 'file_size'],
  material_classes: ['material_id', 'class_id'],
  assignments: ['id', 'teacher_id', 'title', 'description', 'due_at', 'allow_late', 'created_at', 'submission_mode', 'max_file_mb'],
  assignment_classes: ['assignment_id', 'class_id'],
  submissions: ['id', 'assignment_id', 'student_id', 'submission_url', 'student_note', 'submitted_at', 'grade', 'teacher_comment', 'graded_at', 'submission_type', 'drive_file_id', 'file_name', 'file_mime', 'file_size'],
  assignment_returns: ['assignment_id', 'student_id', 'returned_by', 'reason', 'special_due_at', 'status', 'returned_at', 'resubmitted_at'],
  meeting_templates: ['id', 'teacher_id', 'name', 'duration_minutes', 'meeting_type', 'location', 'meeting_url', 'description', 'default_attendance_mode', 'attendance_open_before_minutes', 'attendance_close_after_minutes', 'require_location', 'radius_m', 'reminder_24h', 'reminder_1h', 'created_at', 'updated_at'],
  meetings: ['id', 'class_id', 'teacher_id', 'template_id', 'meeting_number', 'title', 'description', 'meeting_type', 'start_at', 'end_at', 'location', 'meeting_url', 'status', 'calendar_uid', 'calendar_sequence', 'released_at', 'attendance_mode_default', 'attendance_open_before_minutes', 'attendance_close_after_minutes', 'attendance_require_location', 'attendance_radius_m', 'reminder_24h', 'reminder_1h', 'updated_at', 'created_at'],
  attendance_sessions: ['id', 'meeting_id', 'class_id', 'teacher_id', 'title', 'attendance_date', 'open_at', 'close_at', 'mode', 'status', 'require_location', 'latitude', 'longitude', 'radius_m', 'closed_at', 'created_at', 'updated_at'],
  attendances: ['id', 'session_id', 'student_id', 'status', 'latitude', 'longitude', 'distance_m', 'note', 'source', 'marked_by', 'marked_at'],
  notifications: ['id', 'user_id', 'event_key', 'dedupe_key', 'title', 'message', 'action_url', 'is_read', 'created_at'],
  discussions: ['id', 'class_id', 'sender_id', 'recipient_id', 'kind', 'message', 'created_at'],
  password_resets: ['id', 'user_id', 'email', 'otp', 'expires_at', 'used', 'created_at']
};

var NUMERIC_FIELDS = {
  id: true, teacher_id: true, student_id: true, class_id: true, announcement_id: true,
  material_id: true, assignment_id: true, returned_by: true, template_id: true,
  meeting_id: true, session_id: true, marked_by: true, user_id: true, sender_id: true, recipient_id: true,
  is_active: true, allow_late: true, is_read: true, file_size: true, used: true,
  duration_minutes: true, attendance_open_before_minutes: true, attendance_close_after_minutes: true,
  require_location: true, attendance_require_location: true, radius_m: true, attendance_radius_m: true,
  reminder_24h: true, reminder_1h: true, meeting_number: true, calendar_sequence: true, created_by: true, max_file_mb: true
};

var FLOAT_FIELDS = {
  grade: true, latitude: true, longitude: true, distance_m: true
};

var REQUEST_TABLE_CACHE_ = {};

function ensureAllSheets_() {
  var ss = getSpreadsheet_();
  var names = Object.keys(TABLE_SCHEMAS);
  for (var i = 0; i < names.length; i++) {
    var name = names[i];
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
      var headers = TABLE_SCHEMAS[name];
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
    }
  }
}

function coerceCell_(key, val) {
  if (val === '' || val === null || val === undefined) {
    if (FLOAT_FIELDS[key] || key === 'initial_password' || key === 'graded_at' || key === 'teacher_comment' || key === 'resubmitted_at' || key === 'closed_at' || key === 'released_at' || key === 'marked_by' || key === 'dedupe_key' || key === 'template_id' || key === 'meeting_number') {
      return null;
    }
    if (key === 'file_size') return 0;
    return '';
  }
  if (val instanceof Date) {
    return Utilities.formatDate(val, LMS_CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
  }
  if (NUMERIC_FIELDS[key]) {
    var n = Number(val);
    return isNaN(n) ? null : n;
  }
  if (FLOAT_FIELDS[key]) {
    var f = Number(val);
    return isNaN(f) ? null : f;
  }
  return String(val);
}

function readTable_(name) {
  if (REQUEST_TABLE_CACHE_[name]) return REQUEST_TABLE_CACHE_[name];
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(name);
  var defaultHeaders = TABLE_SCHEMAS[name] || [];
  if (!sheet) {
    sheet = ss.insertSheet(name);
    if (defaultHeaders.length) {
      sheet.getRange(1, 1, 1, defaultHeaders.length).setValues([defaultHeaders]);
      sheet.setFrozenRows(1);
    }
    REQUEST_TABLE_CACHE_[name] = [];
    return [];
  }
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) {
    REQUEST_TABLE_CACHE_[name] = [];
    return [];
  }
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function(h) { return String(h).trim(); });
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var rowArr = values[r];
    var nonEmpty = false;
    for (var c = 0; c < headers.length; c++) {
      if (rowArr[c] !== '' && rowArr[c] !== null && rowArr[c] !== undefined) {
        nonEmpty = true;
        break;
      }
    }
    if (!nonEmpty) continue;
    var obj = {};
    for (var k = 0; k < headers.length; k++) {
      var h = headers[k];
      if (!h) continue;
      obj[h] = coerceCell_(h, rowArr[k]);
    }
    for (var d = 0; d < defaultHeaders.length; d++) {
      var dh = defaultHeaders[d];
      if (!(dh in obj)) obj[dh] = coerceCell_(dh, '');
    }
    rows.push(obj);
  }
  REQUEST_TABLE_CACHE_[name] = rows;
  return rows;
}

function writeTable_(name, rows) {
  var ss = getSpreadsheet_();
  var headers = TABLE_SCHEMAS[name];
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  var matrix = [headers];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var arr = [];
    for (var c = 0; c < headers.length; c++) {
      var val = r[headers[c]];
      arr.push(val === null || val === undefined ? '' : val);
    }
    matrix.push(arr);
  }
  sheet.clearContents();
  sheet.getRange(1, 1, matrix.length, headers.length).setValues(matrix);
  sheet.setFrozenRows(1);
  REQUEST_TABLE_CACHE_[name] = rows;
}

function nextId_(rows) {
  var maxId = 0;
  for (var i = 0; i < rows.length; i++) {
    var id = Number(rows[i].id || 0);
    if (id > maxId) maxId = id;
  }
  return maxId + 1;
}

function nowSql_() {
  return Utilities.formatDate(new Date(), LMS_CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
}

function parseTs_(str) {
  if (!str) return 0;
  var iso = String(str).indexOf('T') >= 0 ? String(str) : String(str).replace(' ', 'T');
  var d = new Date(iso);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

/**
 * Opsional: Impor seluruh data dari file migration/lms-seed-data.json di Google Drive.
 */
function importSeedJsonFromDrive(driveFileId) {
  var file = DriveApp.getFileById(driveFileId);
  var json = JSON.parse(file.getBlob().getDataAsString('UTF-8'));
  var tables = json.tables || json;
  ensureAllSheets_();
  var names = Object.keys(TABLE_SCHEMAS);
  for (var i = 0; i < names.length; i++) {
    var t = names[i];
    writeTable_(t, tables[t] || []);
  }
  Logger.log('Impor selesai dari lms-seed-data.json');
}
