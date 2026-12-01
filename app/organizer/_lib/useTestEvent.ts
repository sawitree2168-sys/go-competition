"use client";

import { useEffect, useState } from "react";
import { staffDb } from "./staff";

/** True while the event is in โหมดทดลอง (pairing_preview): exports then carry "ทดสอบระบบการแข่งขันเท่านั้น". */
export function useTestEvent(eventId: string | null | undefined) {
  const [test, setTest] = useState(false);
  useEffect(() => {
    if (!eventId) return;
    let live = true;
    void staffDb()?.from("gt_tournaments").select("pairing_preview").eq("id", eventId).maybeSingle()
      .then(({ data }) => { if (live) setTest(Boolean((data as { pairing_preview?: boolean } | null)?.pairing_preview)); });
    return () => { live = false; };
  }, [eventId]);
  return test;
}
