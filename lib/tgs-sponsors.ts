import { unstable_cache } from 'next/cache';
import { driveLogo, SAMPLE_SPONSORS, safeHttps, type Sponsor } from '@/lib/sponsors';

/**
 * Sponsor logos come straight from the TGS sponsor sheet ("TGS 2026 - Sponsors", tab "Sponsors")
 * and the original files in its Google Drive folder — nothing is uploaded again here.
 * Read only: this site never writes to the sheet or the Drive files.
 * Used by the admin page's "นำเข้าจากชีต TGS" button; visitors read the published list from the database.
 */
export const TGS_SPONSOR_SHEET_ID = '1hmJAaCB1NACEJ336j-BvwpA11KgiDXONAngV8BhrhfI';
const SHEET_CSV = `https://docs.google.com/spreadsheets/d/${TGS_SPONSOR_SHEET_ID}/gviz/tq?tqx=out:csv&sheet=Sponsors`;

/**
 * Temporary stand-ins for files the sheet points to that no longer exist in Drive.
 * TGS (SP006) points to tgs-logo2.png, which is gone; use tgs-logo.jpg from the same folder.
 * Remove an entry once the sheet itself is fixed.
 */
const REPLACED_FILES: Record<string, string> = {
  '13Cx06P0rcdY6-4Mf2jJGnKD5_z6e5K0C': '1j0E6_LtHZMYC6kwzQkEPBJBTX-6oQ5Qt',
};


/** Minimal CSV reader (quoted fields, doubled quotes, commas and line breaks inside quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

const FILE_ID = /^[A-Za-z0-9_-]{10,100}$/;

/** Turns the sheet's rows into the sponsor list shown on the site (active only, by displayOrder). */
export function sponsorsFromCsv(text: string): Sponsor[] {
  const [header, ...rows] = parseCsv(text);
  if (!header) return [];
  const col = (name: string) => header.findIndex(h => h.trim().toLowerCase() === name.toLowerCase());
  const c = { id: col('id'), name: col('name'), file: col('driveFileId'), web: col('websiteUrl'), order: col('displayOrder'), active: col('active') };
  if (c.name < 0 || c.file < 0) return [];
  // Local copies already on this site, keyed by Drive file id, are only a backup if Google is slow.
  const local = new Map(SAMPLE_SPONSORS.filter(s => s.driveFileId && s.fallback).map(s => [s.driveFileId!, s.fallback!]));
  return rows
    .map(r => {
      const sheetId = (r[c.file] ?? '').trim();
      const fileId = REPLACED_FILES[sheetId] ?? sheetId;
      const order = Number(r[c.order] ?? '');
      const sheetRow = (r[c.id] ?? '').trim();
      return {
        id: sheetRow ? `tgs-${sheetRow.toLowerCase().replace(/[^a-z0-9-]/g, '')}` : `tgs-${fileId}`,
        name: (r[c.name] ?? '').trim().slice(0, 120),
        logo: FILE_ID.test(fileId) ? driveLogo(fileId) : '',
        driveFileId: FILE_ID.test(fileId) ? fileId : undefined,
        fallback: local.get(fileId),
        website: safeHttps(r[c.web]), description: '', products: '', services: '', video: '',
        enabled: c.active < 0 || (r[c.active] ?? '').trim().toUpperCase() === 'TRUE',
        startsAt: null, endsAt: null, sample: true, source: `TGS 2026 - Sponsors${sheetRow ? ' · ' + sheetRow : ''}`,
        order: Number.isFinite(order) && (r[c.order] ?? '').trim() !== '' ? order : 9999,
      };
    })
    .filter(s => s.enabled && s.name && s.logo)
    .sort((a, b) => a.order - b.order)
    .slice(0, 50)
    .map(({ order, ...s }) => { void order; return s; });
}

async function fetchSheetSponsors(): Promise<Sponsor[]> {
  const res = await fetch(SHEET_CSV, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
  if (!res.ok) throw new Error(`sponsor sheet ${res.status}`); // errors are not cached
  const list = sponsorsFromCsv(await res.text());
  if (!list.length) throw new Error('sponsor sheet empty');
  return list;
}

/** Shared by every visitor; refreshed from the sheet at most every 10 minutes. */
export const loadTgsSponsors = unstable_cache(fetchSheetSponsors, ['tgs-sponsors-sheet-v1'], { revalidate: 600 });
