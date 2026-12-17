import { NextResponse } from 'next/server';
import { loadTgsSponsors } from '@/lib/tgs-sponsors';

// Read-only copy of the public TGS sponsor sheet, for the admin page's import button.
// Nothing is written to the sheet or to Drive. Visitors never call this.
export async function GET() {
  try {
    const items = await loadTgsSponsors();
    return NextResponse.json({ ok: true, items }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return NextResponse.json({ ok: false, error: 'เปิดชีต TGS 2026 - Sponsors ไม่ได้ในตอนนี้ — ระบบยังใช้ข้อมูลที่บันทึกไว้ตามปกติ' }, { status: 502 });
  }
}
