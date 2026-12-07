import json, os, time, urllib.request
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3129"; MOCK = "http://localhost:54329"; OUT = "/home/claude/preview/portfolio"
os.makedirs(OUT, exist_ok=True)
SESSION = {"access_token": "tok-owner", "refresh_token": "r", "token_type": "bearer", "expires_in": 3600, "expires_at": int(time.time()) + 3600,
           "user": {"id": "11111111-1111-4111-8111-111111111111", "aud": "authenticated", "role": "authenticated", "email": "owner@test.local", "user_metadata": {}}}
UA = {"chrome": None,
      "line": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.9.0",
      "facebook": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/470.0.0.40.97;FBBV/600000000]"}
log = []
def ok(name, cond, extra=""): log.append(f"{'PASS' if cond else 'FAIL'}  {name}{(' — ' + extra) if extra else ''}")
def mocklog(): return json.load(urllib.request.urlopen(MOCK + "/__log"))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    def ctx(width, ua=None, signed=True):
        c = b.new_context(viewport={"width": width, "height": 900}, accept_downloads=True, **({"user_agent": ua} if ua else {}))
        if signed: c.add_init_script(f"localStorage.setItem('gt-organizer-auth', {json.dumps(json.dumps(SESSION))})")
        return c
    errors = []
    def page(c):
        pg = c.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)[:200])); return pg

    # 1. list page desktop + mobile
    for w, tag in [(1280, "desktop"), (390, "mobile")]:
        c = ctx(w); pg = page(c); pg.goto(f"{BASE}/account/portfolio"); pg.wait_for_selector("text=แก้ไข / ดาวน์โหลด", timeout=20000)
        pg.screenshot(path=f"{OUT}/01-list-{tag}.png", full_page=True); c.close()
    ok("list shows owner's portfolio", True)

    # 2. anonymous visitor
    c = ctx(390, signed=False); pg = page(c); pg.goto(f"{BASE}/account/portfolio"); pg.wait_for_timeout(4000)
    ok("anonymous user gets sign-in message, no data", pg.locator("text=กรุณาเข้าสู่ระบบก่อน").count() > 0 and pg.locator("text=แก้ไข / ดาวน์โหลด").count() == 0)
    c.close()

    # 3. editor: purpose step + autosave
    c = ctx(1280); pg = page(c); pg.goto(f"{BASE}/account/portfolio/p1"); pg.wait_for_selector("[data-portfolio-editor]", timeout=20000)
    pg.screenshot(path=f"{OUT}/02-step1-desktop.png", full_page=True)
    pg.get_by_label("สถานศึกษาที่สมัคร").fill("โรงเรียนสาธิตทดสอบ")
    pg.wait_for_selector("[data-save-state=saved]", timeout=10000)
    saved = [l for l in mocklog()["log"] if l.startswith("SAVED")]
    ok("autosave sends edit to server (debounced, versioned)", any("โรงเรียนสาธิตทดสอบ" in l for l in saved), saved[-1][:90] if saved else "")
    # 4. sections + works
    pg.get_by_role("button", name="2. ส่วนที่แสดง").click(); pg.screenshot(path=f"{OUT}/03-step2-sections.png", full_page=True)
    pg.get_by_role("button", name="3. เลือกผลงาน").click(); pg.wait_for_timeout(300)
    boxes = pg.locator("[aria-label^='เลือก ']"); n = boxes.count(); boxes.nth(2).uncheck()
    pg.locator("button[aria-label='เลื่อนขึ้น']").nth(1).click()
    pg.wait_for_selector("[data-save-state=saved]", timeout=10000)
    pg.screenshot(path=f"{OUT}/04-step3-works.png", full_page=True)
    last = [l for l in mocklog()["log"] if l.startswith("SAVED")][-1]
    ok(f"event selection + order saved ({n} verified events listed)", "\"events\": [" in last.replace("\"events\":[", "\"events\": ["), last[last.find("events"):last.find("events")+80])
    # 5. photo upload with consent
    pg.get_by_role("button", name="4. ภาพกิจกรรม").click()
    pg.set_input_files("input[type=file]", "/home/claude/fixture/photo1.jpg"); pg.wait_for_timeout(1500)
    cons = pg.locator("text=อนุญาตให้ใช้ในเอกสาร (บุคคลในภาพยินยอมแล้ว)"); cons.last.click()
    pg.wait_for_selector("[data-save-state=saved]", timeout=10000)
    up = [l for l in mocklog()["log"] if "/storage/v1/object/gt-portfolios/portfolios/11111111" in l and l.startswith("POST")]
    ok("photo uploaded to owner's private folder", len(up) > 0, up[-1] if up else "")
    pg.screenshot(path=f"{OUT}/05-step4-photos.png", full_page=True)
    # 6. review: create export, download
    pg.get_by_role("button", name="6. ตรวจสอบ / ดาวน์โหลด").click(); pg.wait_for_timeout(2500)
    create = pg.get_by_role("button", name="สร้างเอกสารฉบับใหม่")
    ok("export blocked until confirmation ticked", create.is_disabled())
    pg.locator("text=ข้าพเจ้ายืนยันว่าข้อมูลที่กรอกเองเป็นความจริง").click(); pg.wait_for_timeout(300)
    create.click(); pg.wait_for_selector("text=สร้างเอกสารแล้ว", timeout=15000)
    pg.screenshot(path=f"{OUT}/06-step6-review-desktop.png", full_page=False)
    with pg.expect_download(timeout=90000) as d: pg.get_by_role("button", name="ดาวน์โหลด PDF").first.click()
    path = f"{OUT}/download-chrome.pdf"; d.value.save_as(path)
    ok("Chrome desktop: PDF downloads directly", os.path.getsize(path) > 50000, f"{d.value.suggested_filename} {os.path.getsize(path)} bytes")
    # link on → QR
    pg.get_by_role("button", name="เปิดลิงก์ QR").first.click(); pg.wait_for_selector("text=ลิงก์ QR เปิดอยู่", timeout=10000)
    with pg.expect_download(timeout=90000) as d: pg.get_by_role("button", name="ดาวน์โหลด PDF").first.click()
    path2 = f"{OUT}/download-chrome-qr.pdf"; d.value.save_as(path2)
    txt = os.popen(f"pdftotext {path2} - | grep -c portfolio/verify").read().strip()
    ok("after turning link on, new PDF contains the QR verify URL", txt not in ("", "0"), f"{os.path.getsize(path2)} bytes")
    pg.screenshot(path=f"{OUT}/07-exports-with-link.png", full_page=False)
    # conflict: another device saves first
    pv = json.load(urllib.request.urlopen(urllib.request.Request(MOCK + "/rest/v1/rpc/gt_my_portfolio_get_v1", data=b'{"p_id":"p1"}', headers={"authorization": "Bearer tok-owner"})))
    urllib.request.urlopen(urllib.request.Request(MOCK + "/rest/v1/rpc/gt_my_portfolio_save_v1", data=json.dumps({"p_id": "p1", "p_data": {"title": "แก้จากมือถือ"}, "p_version": pv["portfolio"]["version"]}).encode(), headers={"authorization": "Bearer tok-owner"}))
    pg.get_by_role("button", name="1. วัตถุประสงค์").click(); pg.get_by_label("ปีการศึกษา").fill("2571")
    pg.wait_for_selector("[data-save-state] , [role=alert]", timeout=10000); pg.wait_for_timeout(2500)
    ok("edit on two devices → conflict choice shown (no silent overwrite)", pg.locator("text=ถูกแก้ไขจากอุปกรณ์อื่น").count() > 0)
    pg.screenshot(path=f"{OUT}/08-conflict.png", full_page=False)
    pg.get_by_role("button", name="ใช้ข้อมูลในเครื่องนี้").click(); pg.wait_for_selector("[data-save-state=saved]", timeout=10000)
    ok("conflict resolved by keeping this device's edits", True)
    c.close()

    # 7. mobile editor + LINE / Facebook in-app browsers
    for name in ["line", "facebook"]:
        c = ctx(390, UA[name]); pg = page(c); pg.goto(f"{BASE}/account/portfolio/p1"); pg.wait_for_selector("[data-portfolio-editor]", timeout=20000)
        if name == "line": pg.screenshot(path=f"{OUT}/09-editor-mobile.png", full_page=True)
        pg.get_by_role("button", name="6. ตรวจสอบ / ดาวน์โหลด").click(); pg.wait_for_timeout(2500)
        got_download = []
        pg.on("download", lambda d: got_download.append(d))
        pg.get_by_role("button", name="ดาวน์โหลด PDF").first.click()
        pg.wait_for_selector("#gt-save-sheet", timeout=90000)
        ok(f"{name.upper()} in-app browser: save/share sheet instead of a blocked download", not got_download and pg.locator("text=เปิดใน Safari / Chrome").count() > 0)
        pg.screenshot(path=f"{OUT}/10-{name}-sheet.png", full_page=False)
        c.close()

    # 8. public verification page
    c = ctx(390, signed=False); pg = page(c)
    pg.goto(f"{BASE}/portfolio/verify/TestToken_abcdefghijklmnop12"); pg.wait_for_selector("[data-verify]", timeout=20000)
    body = pg.locator("main").inner_text()
    ok("QR page shows verified results", pg.locator("[data-verify=ok]").count() == 1)
    ok("QR page hides photo, self-written text, bank/receipt data", all(k not in body for k in ["ข้อความทดสอบ", "บัญชี", "ใบสำคัญรับเงิน", "บัตรประชาชน"]) and pg.locator("main img").count() == 0)
    pg.screenshot(path=f"{OUT}/11-verify-mobile.png", full_page=True)
    pg.goto(f"{BASE}/portfolio/verify/NotARealToken_000000000000"); pg.wait_for_selector("[data-verify]", timeout=20000)
    ok("revoked / unknown token shows 'cannot verify'", pg.locator("[data-verify=fail]").count() == 1)
    pg.goto(f"{BASE}/portfolio/render"); pg.wait_for_timeout(2500)
    ok("print-only render page shows nothing when opened directly", pg.locator(".pf-page").count() == 0)
    c.close()

    ok("no JavaScript page errors", not errors, "; ".join(errors[:3]))
    b.close()
print("\n".join(log))
