"use client";

// ใบประกาศกรรมการ / สต๊าฟ ของบัญชีนี้ (ในหน้า "บัญชีของฉัน") — เฉพาะงานที่ผู้จัดเปิดให้ดาวน์โหลดแล้ว
import { useEffect, useState } from "react";
import { staffDb } from "@/app/organizer/_lib/staff";
import CrewCertificates from "@/app/athletes/[id]/CrewCertificates";
import type { CrewCert } from "@/app/athletes/[id]/crew-certificate";

export function MyCrewCertificates({ athleteId }: { athleteId: string }) {
  const [certs, setCerts] = useState<CrewCert[]>([]);
  useEffect(() => {
    let live = true;
    staffDb()?.rpc("gt_athlete_crew_certificates_v1", { p_athlete: athleteId }).then(({ data, error }) => {
      if (live && !error && Array.isArray(data)) setCerts(data as CrewCert[]);
    });
    return () => { live = false; };
  }, [athleteId]);
  if (!certs.length) return null;
  return <div id="crew-certificates" className="scroll-mt-4"><CrewCertificates certs={certs} athleteId={athleteId} /></div>;
}
