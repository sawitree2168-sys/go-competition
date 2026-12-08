/** GO TOURNAMENT: move verified intake images to private Drive storage.
 * Set script property BRIDGE_KEY before setup. The key is scoped to intake archives.
 * No Web App deployment or public Drive sharing is needed.
 */
const ARCHIVE_API = 'https://go-competition.vercel.app/api/intake/drive-archive';
const BRIDGE_CONFIG_FILE = ''; // Private setup file ID, filled for this installation.
const ARCHIVE_ROOT = '1LHpv80OiFCqnx_vfey-mrZ0dwzG0Gjyq';
function api_(payload) {
  const key = PropertiesService.getScriptProperties().getProperty('BRIDGE_KEY');
  if (!key) throw new Error('Set BRIDGE_KEY in script properties first');
  const options = {headers: {'x-drive-bridge-key': key}, muteHttpExceptions: true};
  if (payload) { options.method = 'post'; options.contentType = 'application/json'; options.payload = JSON.stringify(payload); }
  const res = UrlFetchApp.fetch(ARCHIVE_API, options);
  if (res.getResponseCode() !== 200) throw new Error('Archive API returned ' + res.getResponseCode());
  return JSON.parse(res.getContentText());
}
function digest_(bytes) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes).map(b => ((b + 256) % 256).toString(16).padStart(2,'0')).join('');
}
function folderFor_(root, item) {
  const title = (item.event || 'รอยืนยันรายการ').replace(/[\\/:*?"<>|]/g,' ').slice(0,130) + ' — ' + item.id.slice(0,8);
  const found = root.getFoldersByName(title);
  return found.hasNext() ? found.next() : root.createFolder(title);
}
function archiveIntakePhotos() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const root = DriveApp.getFolderById(ARCHIVE_ROOT);
    const started = Date.now();
    for (let batch=0; batch<10 && Date.now()-started<240000; batch++) {
      const queue = api_();
      if (queue.root !== ARCHIVE_ROOT) throw new Error('Unexpected destination');
      if (!queue.files.length) break;
      for (const item of queue.files) {
        const response = UrlFetchApp.fetch(item.source);
        const blob = response.getBlob(), bytes = blob.getBytes(), hash = digest_(bytes);
        const folder = folderFor_(root,item);
        let file;
        if (item.drive_file_id) file = DriveApp.getFileById(item.drive_file_id);
        else {
          const name = item.path.split('/')[1] + '_' + String(item.name).replace(/[\\/:*?"<>|]/g,'_').slice(0,100);
          const existing = folder.getFilesByName(name);
          file = existing.hasNext() ? existing.next() : folder.createFile(blob.setName(name));
        }
        if (file.isTrashed() || file.getSharingAccess() !== DriveApp.Access.PRIVATE || digest_(file.getBlob().getBytes()) !== hash) throw new Error('Drive copy not private or checksum mismatch; source retained');
        api_({id:item.id,path:item.path,drive_file_id:file.getId(),size:bytes.length,sha256:hash,root:ARCHIVE_ROOT});
      }
    }
  } finally { lock.releaseLock(); }
}
/** Run after reviewing permissions. Validates destination and server before installing the timer. */
function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('BRIDGE_KEY') && BRIDGE_CONFIG_FILE) {
    const config = JSON.parse(DriveApp.getFileById(BRIDGE_CONFIG_FILE).getBlob().getDataAsString());
    if (config.root !== ARCHIVE_ROOT || config.endpoint !== ARCHIVE_API) throw new Error('Wrong bridge configuration');
    props.setProperty('BRIDGE_KEY', config.key);
  }
  const root = DriveApp.getFolderById(ARCHIVE_ROOT);
  if (root.getSharingAccess() !== DriveApp.Access.PRIVATE) throw new Error('Destination must stay private');
  api_();
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'archiveIntakePhotos')) {
    ScriptApp.newTrigger('archiveIntakePhotos').timeBased().everyMinutes(5).create();
  }
  console.log('Drive archive ready: ' + root.getName());
}
