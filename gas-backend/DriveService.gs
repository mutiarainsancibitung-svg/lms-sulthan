/**
 * Manajemen upload & organisasi folder Google Drive otomatis untuk LMS SULTHAN:
 * Root Folder -> Mata Kuliah / Kelas -> Materi / Tugas -> Judul Materi / Judul Tugas -> Mahasiswa.
 */
function sanitizeDriveSegment_(text, maxLen) {
  var clean = String(text || '')
    .replace(/[\\/:*?"<>|#%]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'Umum';
  return maxLen && clean.length > maxLen ? clean.slice(0, maxLen).trim() : clean;
}

function formatClassFolderName_(cls, fallbackCode) {
  if (cls && (cls.code || cls.name)) {
    var code = String(cls.code || '').trim();
    var name = String(cls.name || '').trim();
    if (code && name) {
      if (name.toUpperCase().indexOf(code.toUpperCase()) === 0) {
        return sanitizeDriveSegment_(name, 90);
      }
      return sanitizeDriveSegment_(code + ' - ' + name, 90);
    }
    return sanitizeDriveSegment_(name || code, 90);
  }
  return sanitizeDriveSegment_(fallbackCode || 'Kelas Umum', 90);
}

function getOrCreateFolder_(parentFolder, name) {
  var it = parentFolder.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parentFolder.createFolder(name);
}

function resolveFolderPath_(rootFolder, pathSegments) {
  var current = rootFolder;
  for (var i = 0; i < pathSegments.length; i++) {
    var seg = sanitizeDriveSegment_(pathSegments[i], 90);
    if (seg) current = getOrCreateFolder_(current, seg);
  }
  return current;
}

function getRootDriveFolder_() {
  var folderId = getProp_('ROOT_DRIVE_FOLDER_ID', '');
  if (folderId) {
    return DriveApp.getFolderById(folderId);
  }
  var root = DriveApp.getRootFolder();
  var appFolder = getOrCreateFolder_(root, 'LMS_SULTHAN_FILES');
  PropertiesService.getScriptProperties().setProperty('ROOT_DRIVE_FOLDER_ID', appFolder.getId());
  return appFolder;
}

function uploadFileToDrive_(fileObj, pathOrCategory, subFolderName, extraShortcutPaths) {
  if (!fileObj || !fileObj.base64 || !fileObj.name) {
    throw new Error('Data file upload tidak lengkap.');
  }
  var rawB64 = String(fileObj.base64);
  var commaIdx = rawB64.indexOf(',');
  var cleanB64 = commaIdx >= 0 ? rawB64.slice(commaIdx + 1) : rawB64;
  var bytes = Utilities.base64Decode(cleanB64);
  var maxAllowedBytes = Number(fileObj.maxBytes || 0) > 0 ? Number(fileObj.maxBytes) : LMS_CONFIG.MAX_UPLOAD_BYTES;
  if (bytes.length > maxAllowedBytes) {
    var mbLabel = Math.round((maxAllowedBytes / (1024 * 1024)) * 10) / 10;
    throw new Error('Ukuran file melebihi batas maksimal ' + mbLabel + ' MB.');
  }

  var segments = [];
  var shortcuts = [];
  if (Array.isArray(pathOrCategory)) {
    segments = pathOrCategory.filter(Boolean);
    shortcuts = Array.isArray(subFolderName) ? subFolderName : (extraShortcutPaths || []);
  } else {
    if (pathOrCategory) segments.push(pathOrCategory);
    if (subFolderName) segments.push(subFolderName);
    if (Array.isArray(extraShortcutPaths)) shortcuts = extraShortcutPaths;
  }
  if (!segments.length) segments = ['Umum'];

  var mime = fileObj.mimeType || 'application/octet-stream';
  var blob = Utilities.newBlob(bytes, mime, fileObj.name);

  var rootFolder = getRootDriveFolder_();
  var targetFolder = resolveFolderPath_(rootFolder, segments);

  var driveFile = targetFolder.createFile(blob);
  try {
    driveFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    // Workspace domain policies may restrict ANYONE_WITH_LINK; fallback to DOMAIN_WITH_LINK
    try {
      driveFile.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (e2) {}
  }

  var fileId = driveFile.getId();

  // Jika file dibagikan ke >1 kelas, buat shortcut otomatis di folder kelas lainnya
  if (shortcuts && shortcuts.length && typeof targetFolder.createShortcut === 'function') {
    for (var s = 0; s < shortcuts.length; s++) {
      var altPath = shortcuts[s];
      if (!altPath || !altPath.length) continue;
      try {
        var altFolder = resolveFolderPath_(rootFolder, altPath);
        altFolder.createShortcut(fileId);
      } catch (scErr) {
        // Lewati jika shortcut tidak didukung di domain Drive
      }
    }
  }

  return {
    drive_file_id: fileId,
    file_name: driveFile.getName(),
    file_mime: driveFile.getMimeType(),
    file_size: bytes.length,
    folder_path: segments.join(' / '),
    url: 'https://drive.google.com/file/d/' + fileId + '/view'
  };
}
