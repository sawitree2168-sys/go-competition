import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDanAnnouncements, announceDate } from "./dan-announcements.mjs";

const html = `<div class="entry-content"><h2>ขอแสดงความยินดีกับนักหมากล้อมระดับดั้งคนใหม่</h2>
<p style="text-align:center">ลำดับที่ 1,189 (2/12/2569)</p>
<p><img src="https://www.thaigo.org/wp-content/uploads/2026/12/a-225x300.jpeg" alt=""></p>
<p style="text-align:center">เด็กชายณัฐกฤษณ์ เรืองรัตนอัมพร</p>
<p>Qualifier 1 :ณฐพัชร์ โคมทองสถิตย์<br />Qualifier 2 :ไชย โขวิฑูรกิจ<br/>Verifier :วรวัฒน์ ธนพัฒน์โสภณ</p>
<p>&#8211; &#8211; &#8211; &#8211; &#8211;</p>
<p>ลำดับที่ 1,186 (24/11/2569)</p><figure><img src="x.jpg"></figure>
<p>นางสาว ทดสอบ&nbsp;ชื่อ</p><p>Qualifier 1 : เบี้ยบน สถิตธนาสาร</p><p>Qualifier 2 : ภูมิ เหลืองจามีกร</p><p>Verifier : SHI JIN BO</p>
<p>– – – – –</p>
<p>ลำดับที่ 1,171 (/10/2569)</p><p>เด็กหญิงวันที่ หาย</p><p>Qualifier 1 :ก ข</p>
</div>`;

test("parses entries", () => {
  const r = parseDanAnnouncements(html);
  assert.equal(r.length, 3);
  assert.deepEqual(r[0], { dan_number: 1189, date_text: "2/12/2569", announced_on: "2026-12-02", title: "เด็กชาย",
    full_name: "ณัฐกฤษณ์ เรืองรัตนอัมพร", qualifier1_name: "ณฐพัชร์ โคมทองสถิตย์", qualifier2_name: "ไชย โขวิฑูรกิจ", verifier_name: "วรวัฒน์ ธนพัฒน์โสภณ",
    photo_url: "https://www.thaigo.org/wp-content/uploads/2026/12/a-225x300.jpeg" });
  assert.equal(r[1].photo_url, null); // only photos hosted by the association
  assert.equal(r[1].title, "นางสาว");
  assert.equal(r[1].full_name, "ทดสอบ ชื่อ");
  assert.equal(r[1].verifier_name, "SHI JIN BO");
  assert.equal(r[2].announced_on, null);
});

test("dates", () => {
  assert.equal(announceDate("21/7//2569"), null);
  assert.equal(announceDate("31/2/2569"), null);
  assert.equal(announceDate("7/11/2026"), "2026-11-07");
});
