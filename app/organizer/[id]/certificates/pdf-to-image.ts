// Turns the first page of an uploaded certificate PDF into a JPEG (2000 px wide) so it can be used as the event's certificate picture.
// The worker is a pinned copy in /public (same version as package.json pdfjs-dist).
const WORKER = "/vendor/pdfjs-5.7.284/pdf.worker.min.mjs";

export async function pdfFirstPageToJpeg(file: File, width = 2000): Promise<File> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = WORKER;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: width / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const blob = await new Promise<Blob>((ok, bad) => canvas.toBlob((b) => (b ? ok(b) : bad(new Error("canvas"))), "image/jpeg", 0.93));
    return new File([blob], file.name.replace(/\.pdf$/i, "") + ".jpg", { type: "image/jpeg" });
  } finally {
    void doc.destroy();
  }
}
