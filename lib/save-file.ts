// Saving a file the site made (certificate, receipt, results picture/PDF) on every phone.
//
// 6 Dec 2026: parents opening the site inside LINE (and Facebook / Instagram) on iPhone tapped "ดาวน์โหลด PDF" and got
// "This site is attempting to open an external application" — those in-app browsers cannot save a download link.
// Normal browsers (Safari, Chrome) still download straight away. Inside an in-app browser we show a small sheet
// instead: share/save via the phone's share menu (Files, Photos, LINE…), long-press a picture, or open the page
// in Safari/Chrome, where the normal download works.

const IN_APP = /\bLine\/|FBAN|FBAV|FB_IAB|FBIOS|Instagram|MicroMessenger|TikTok|musical_ly|BytedanceWebview/i;

export const inAppBrowser = () => typeof navigator !== "undefined" && IN_APP.test(navigator.userAgent);

function directDownload(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = name; a.rel = "noopener"; a.style.display = "none";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Link to this page that LINE opens in the phone's normal browser (LINE honours ?openExternalBrowser=1). */
function externalLink() {
  const url = new URL(window.location.href);
  url.searchParams.set("openExternalBrowser", "1");
  return url.toString();
}

function button(text: string, primary: boolean) {
  const b = document.createElement("button");
  b.type = "button"; b.textContent = text;
  Object.assign(b.style, {
    display: "block", width: "100%", minHeight: "50px", marginTop: "10px", borderRadius: "14px", font: "700 16px/1.3 Prompt, system-ui, sans-serif",
    border: primary ? "0" : "2px solid #94b2d7", background: primary ? "linear-gradient(180deg,#1a6fe0,#0b4fb3)" : "#fff", color: primary ? "#fff" : "#12335e", cursor: "pointer",
  });
  return b;
}

function sheet(blob: Blob, name: string) {
  document.getElementById("gt-save-sheet")?.remove();
  const url = URL.createObjectURL(blob);
  const file = new File([blob], name, { type: blob.type });
  const isImage = blob.type.startsWith("image/");
  const shade = document.createElement("div");
  shade.id = "gt-save-sheet";
  shade.setAttribute("role", "dialog"); shade.setAttribute("aria-modal", "true"); shade.setAttribute("aria-label", "บันทึกไฟล์");
  Object.assign(shade.style, { position: "fixed", inset: "0", zIndex: "1000", background: "rgba(5,20,45,.62)", display: "flex", alignItems: "flex-end", justifyContent: "center", padding: "12px" });
  const box = document.createElement("div");
  Object.assign(box.style, { width: "100%", maxWidth: "460px", maxHeight: "92vh", overflowY: "auto", background: "#fff", color: "#12335e", borderRadius: "20px", padding: "18px", boxShadow: "0 18px 40px rgba(0,0,0,.35)", font: "400 15px/1.5 Prompt, system-ui, sans-serif" });
  const close = () => { shade.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  shade.addEventListener("click", (e) => { if (e.target === shade) close(); });

  const h = document.createElement("h2"); h.textContent = "📥 บันทึกไฟล์";
  Object.assign(h.style, { margin: "0", font: "700 19px/1.3 Prompt, system-ui, sans-serif", color: "#0a1f4d" });
  const p = document.createElement("p");
  p.textContent = "แอป LINE / Facebook ดาวน์โหลดไฟล์โดยตรงไม่ได้ เลือกวิธีด้านล่างได้เลยค่ะ";
  Object.assign(p.style, { margin: "6px 0 0", color: "#3f5677" });
  box.append(h, p);

  if (isImage) {
    const img = document.createElement("img"); img.src = url; img.alt = name;
    Object.assign(img.style, { display: "block", width: "100%", marginTop: "12px", borderRadius: "10px", border: "1px solid #d5e2f3" });
    const tip = document.createElement("p"); tip.textContent = "👆 กดค้างที่รูป แล้วเลือก \"บันทึกรูปภาพ\" (Save Image)";
    Object.assign(tip.style, { margin: "8px 0 0", fontWeight: "600", textAlign: "center" });
    box.append(img, tip);
  }

  const status = document.createElement("p");
  Object.assign(status.style, { margin: "8px 0 0", minHeight: "1em", color: "#7d1d15", fontSize: "14px" });
  if (typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })) {
    const share = button(isImage ? "📤 บันทึก / แชร์รูป" : "📤 บันทึก / แชร์ไฟล์ PDF", true);
    share.addEventListener("click", async () => {
      try { await navigator.share({ files: [file], title: name }); close(); }
      catch (e) { if (!(e instanceof DOMException && e.name === "AbortError")) status.textContent = "เปิดเมนูแชร์ไม่สำเร็จ ลองปุ่มเปิดในเบราว์เซอร์ด้านล่างค่ะ"; }
    });
    const hint = document.createElement("p"); hint.textContent = "ในเมนูที่ขึ้นมา เลือก \"บันทึกไปยังไฟล์\" หรือ \"บันทึกรูปภาพ\"";
    Object.assign(hint.style, { margin: "4px 0 0", fontSize: "13px", color: "#3f5677", textAlign: "center" });
    box.append(share, hint);
  }
  const external = button("🌐 เปิดใน Safari / Chrome แล้วโหลดใหม่", false);
  external.addEventListener("click", () => { window.location.href = externalLink(); });
  const shut = button("ปิด", false);
  shut.addEventListener("click", close);
  box.append(external, status, shut);
  shade.appendChild(box);
  document.body.appendChild(shade);
}

/** Download a file the site made; inside LINE / Facebook in-app browsers, show the save sheet instead. */
export function saveFile(blob: Blob, name: string) {
  if (inAppBrowser()) sheet(blob, name);
  else directDownload(blob, name);
}
