"use client";
import { useCallback, useEffect, useState } from "react";
import PortfolioDocument from "@/components/portfolio/PortfolioDocument";
import { buildPortfolioModel, type PortfolioRecord, type Verified } from "@/lib/portfolio/model";

export type RenderInput = {
  verified: Verified; self: PortfolioRecord; photoUrls: Record<string, string>;
  verifyUrl: string | null; createdAt: string; fingerprint: string | null;
};
declare global { interface Window { __PORTFOLIO__?: RenderInput; __PORTFOLIO_READY__?: boolean; __PORTFOLIO_PAGES__?: number } }

/** Wait until every <img> on the page has finished (or failed) loading. */
async function imagesSettled() {
  const imgs = Array.from(document.images);
  await Promise.all(imgs.map((im) => im.complete ? null : new Promise((r) => { im.onload = im.onerror = r; })));
}

export default function RenderClient() {
  const [input, setInput] = useState<RenderInput | null>(null);
  useEffect(() => { setInput(window.__PORTFOLIO__ ?? null); }, []);
  const ready = useCallback(() => {
    void (async () => {
      await document.fonts.ready;
      await imagesSettled();
      window.__PORTFOLIO_PAGES__ = document.querySelectorAll(".pf-page").length;
      window.__PORTFOLIO_READY__ = true;
    })();
  }, []);
  if (!input) return <main className="pf-render-empty">—</main>;
  const model = buildPortfolioModel(input.verified, input.self, (p) => input.photoUrls[p] ?? null);
  return <main className="pf-render">
    {/* only the document is printed: hide the site's navigation and banners that the root layout adds */}
    <style>{"body>*:not(main.pf-render){display:none!important}body{background:#fff!important}.pf-render .pf-doc{display:block;padding:0;gap:0}.pf-render .pf-page{box-shadow:none}"}</style>
    <PortfolioDocument model={model} certs={input.verified.certificates} verifyUrl={input.verifyUrl} createdAt={input.createdAt} fingerprint={input.fingerprint} onReady={ready} />
  </main>;
}
