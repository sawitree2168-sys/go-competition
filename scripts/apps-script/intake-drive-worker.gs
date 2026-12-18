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
/** Intake archive setup (needs SUPABASE_SERVICE_ROLE_KEY on Vercel — not configured yet). */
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


/* ───────────── NEWS WORKFLOW V2: สำรองภาพข่าวเข้า Google Drive ─────────────
 * ภาพที่แสดงบนเว็บอยู่ที่เดิม (Supabase gt-site-assets/news/… หรือ /images/…) · Drive เป็นสำเนาสำรอง
 * ปลายทาง: 03 NEWS & ARTICLES / <ปี> / <รหัสข่าว 8 ตัว> <หัวข้อ> / cover_… , section-N_…
 * คิวมาจากฐานข้อมูล (gt_news_drive_queue_v1) — ข่าวใหม่/ภาพใหม่เข้าคิวเองเมื่อบันทึกข่าว
 * โทเคนอ่านจากไฟล์ส่วนตัวใน Drive ของเจ้าของระบบ (NEWS_CONFIG_FILE) ตอนรัน setupNews() ครั้งแรก
 * วิธีติดตั้ง: script.google.com → New project → วางไฟล์นี้ → เลือก setupNews → Run → อนุญาตสิทธิ์ (ทำครั้งเดียว)
 */
const NEWS_RPC = 'https://bqyokjwuxyzyiripijbs.supabase.co/rest/v1/rpc/';
const NEWS_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJxeW9rand1eHl6eWlyaXBpamJzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzczODk1MDksImV4cCI6MjA5Mjk2NTUwOX0.rcn-EBVPtPo-Re7lxPFIVB-t4dtJ0hh3ScNezdL2GbQ'; // public anon key (อ่านได้อยู่แล้วบนเว็บ)
const NEWS_ROOT = '1cEyq1HzbjD3-AexJjMJbQRRj1tyQPqry'; // 03 NEWS & ARTICLES
const NEWS_CONFIG_FILE = '1QkDwtJKmBZAQg3mF3O3xx-BQTMKkgaKe'; // ไฟล์ลับ news-drive-backup-key (ไม่แชร์)

function newsRpc_(fn, body) {
  const res = UrlFetchApp.fetch(NEWS_RPC + fn, {method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: {apikey: NEWS_ANON_KEY, Authorization: 'Bearer ' + NEWS_ANON_KEY}, payload: JSON.stringify(body)});
  if (res.getResponseCode() !== 200) throw new Error(fn + ' HTTP ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
  return JSON.parse(res.getContentText());
}
function newsToken_() {
  const t = PropertiesService.getScriptProperties().getProperty('NEWS_DRIVE_TOKEN');
  if (!t) throw new Error('Run setupNews() first');
  return t;
}
function childFolder_(parent, name) {
  const found = parent.getFoldersByName(name);
  return found.hasNext() ? found.next() : parent.createFolder(name);
}
function backupNewsImages() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const token = newsToken_(), root = DriveApp.getFolderById(NEWS_ROOT), started = Date.now();
    for (let batch = 0; batch < 10 && Date.now() - started < 240000; batch++) {
      const queue = newsRpc_('gt_news_drive_queue_v1', {p_token: token, p_limit: 10});
      if (queue.root !== NEWS_ROOT) throw new Error('Unexpected destination');
      if (!queue.files.length) break;
      for (const item of queue.files) {
        let folderId = null;
        try {
          const folder = childFolder_(childFolder_(root, item.year), String(item.folder).trim());
          folderId = folder.getId();
          const name = String(item.name).slice(0, 120);
          const existing = folder.getFilesByName(name);
          let file;
          if (existing.hasNext()) file = existing.next();
          else {
            const res = UrlFetchApp.fetch(item.source, {muteHttpExceptions: true, followRedirects: true});
            if (res.getResponseCode() !== 200) throw new Error('ดาวน์โหลดภาพไม่ได้ HTTP ' + res.getResponseCode());
            const blob = res.getBlob();
            if (!/^image\//.test(blob.getContentType())) throw new Error('ไม่ใช่ไฟล์ภาพ: ' + blob.getContentType());
            file = folder.createFile(blob.setName(name));
          }
          newsRpc_('gt_news_drive_report_v1', {p_token: token, p_id: item.id, p_drive_file_id: file.getId(), p_folder_id: folderId, p_error: null});
        } catch (e) {
          newsRpc_('gt_news_drive_report_v1', {p_token: token, p_id: item.id, p_drive_file_id: null, p_folder_id: folderId, p_error: String(e && e.message || e)});
        }
      }
    }
  } finally { lock.releaseLock(); }
}
/** ติดตั้งครั้งเดียว: อ่านโทเคนจากไฟล์ลับ ตรวจโฟลเดอร์ปลายทาง ทดสอบคิว แล้วตั้งเวลาทำงานทุก 5 นาที */
function setupNews() {
  const props = PropertiesService.getScriptProperties();
  const config = JSON.parse(DriveApp.getFileById(NEWS_CONFIG_FILE).getBlob().getDataAsString());
  if (config.name !== 'news-drive' || config.root !== NEWS_ROOT) throw new Error('Wrong news backup configuration');
  props.setProperty('NEWS_DRIVE_TOKEN', config.token);
  const root = DriveApp.getFolderById(NEWS_ROOT);
  newsRpc_('gt_news_drive_queue_v1', {p_token: config.token, p_limit: 1});
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'backupNewsImages')) {
    ScriptApp.newTrigger('backupNewsImages').timeBased().everyMinutes(5).create();
  }
  backupNewsImages();
  console.log('News Drive backup ready: ' + root.getName());
}
