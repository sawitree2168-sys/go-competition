/** Add new complete template definitions here; choices are saved by ID, never by array position. */
export const TEMPLATE_KEY = 'gt_page_templates_v1';
export const TEMPLATE_SCOPES = ['dashboard', 'profile', 'institution'];
export const PAGE_TEMPLATES = [
  { id: 'sapphire-gold', name: 'น้ำเงิน–ทอง คลาสสิก', description: 'กรอบชัด ปุ่มใหญ่ พร้อมภาพกระดานหมากล้อม', layout: 'classic', banner: '/images/templates/sapphire-gold/banner.webp' },
  { id: 'sapphire-compact', name: 'น้ำเงิน–ทอง กระชับ', description: 'เมนูกระชับ ลดพื้นที่ว่าง อ่านงานได้เร็วขึ้น', layout: 'compact', banner: '/images/templates/sapphire-gold/banner.webp' },
];
export const DEFAULT_TEMPLATE = 'sapphire-gold';
export function templateById(id) { return PAGE_TEMPLATES.find(t => t.id === id) ?? PAGE_TEMPLATES[0]; }
export function normalizeTemplates(value) {
  return Object.fromEntries(TEMPLATE_SCOPES.map(scope => [scope, templateById(value && typeof value === 'object' ? value[scope] : null).id]));
}
/** Only a successful authenticated server write can change the applied preference. */
export async function savePageTemplate(db, userId, scope, templateId) {
  if (!TEMPLATE_SCOPES.includes(scope) || !PAGE_TEMPLATES.some(t => t.id === templateId)) throw new Error('เทมเพลตไม่ถูกต้อง');
  const { data, error } = await db.auth.getUser();
  if (error || !data.user || data.user.id !== userId) throw new Error('บัญชีเปลี่ยนไป กรุณาเข้าสู่ระบบใหม่');
  const preferences = { ...normalizeTemplates(data.user.user_metadata?.[TEMPLATE_KEY]), [scope]: templateId };
  const result = await db.auth.updateUser({ data: { [TEMPLATE_KEY]: preferences } });
  if (result.error || result.data.user?.id !== userId) throw new Error('บันทึกไม่สำเร็จ กรุณาลองใหม่');
  const saved = normalizeTemplates(result.data.user.user_metadata?.[TEMPLATE_KEY]);
  if (saved[scope] !== templateId) throw new Error('ยังยืนยันการบันทึกไม่ได้ กรุณาโหลดใหม่');
  return saved;
}
