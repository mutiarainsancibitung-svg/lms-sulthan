/**
 * Manajemen upload & organisasi folder Google Drive untuk tugas, materi, dan branding.
 */
function getOrCreateFolder_(parentFolder, name) {
  var it = parentFolder.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parentFolder.createFolder(name);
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

function uploadFileToDrive_(fileObj, category, subFolderName) {
  if (!fileObj || !fileObj.base64 || !fileObj.name) {
    throw new Error('Data file upload tidak lengkap.');
  }
  var rawB64 = String(fileObj.base64);
  var commaIdx = rawB64.indexOf(',');
  var cleanB64 = commaIdx >= 0 ? rawB64.slice(commaIdx + 1) : rawB64;
  var bytes = Utilities.base64Decode(cleanB64);
  if (bytes.length > LMS_CONFIG.MAX_UPLOAD_BYTES) {
    throw new Error('Ukuran file melebihi batas maksimal 20 MB.');
  }

  var mime = fileObj.mimeType || 'application/octet-stream';
  var blob = Utilities.newBlob(bytes, mime, fileObj.name);

  var rootFolder = getRootDriveFolder_();
  var catFolder = getOrCreateFolder_(rootFolder, category || 'uploads');
  var targetFolder = subFolderName ? getOrCreateFolder_(catFolder, String(subFolderName)) : catFolder;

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
  return {
    drive_file_id: fileId,
    file_name: driveFile.getName(),
    file_mime: driveFile.getMimeType(),
    file_size: bytes.length,
    url: 'https://drive.google.com/file/d/' + fileId + '/view'
  };
}
