import type {HistoryWall} from './history-walllist';

type Identity = {go_id: string | null; full_name: string;verified?:boolean};
const nameKey = (name: string) => name.normalize('NFC').trim().replace(/\s+/g, ' ');

/** Add navigation identities only; never recalculate source ranks, scores or opponent numbers. */
export function linkWallIdentities(wall: HistoryWall, identities: Identity[]): HistoryWall {
 const byName = new Map<string, Set<string>>();
 // External same-name records are suggestions only; they cannot confirm identity.
 for(const person of identities){
  if(!person.verified||!person.go_id)continue;
  const key=nameKey(person.full_name),ids=byName.get(key)??new Set<string>();ids.add(person.go_id);byName.set(key,ids);
 }
 for (const row of wall.rows) if (row.go_id) {
  const key = nameKey(row.full_name), ids = byName.get(key) ?? new Set<string>();
  ids.add(row.go_id); byName.set(key, ids);
 }
 const resolve = (name: string | null) => {
  const ids = name ? byName.get(nameKey(name)) : undefined;
  return ids?.size === 1 ? [...ids][0] : null;
 };
 return {...wall, rows: wall.rows.map(row => ({...row,
  go_id: row.go_id ?? resolve(row.full_name),
  rounds: row.rounds?.map(round => ({...round,
   opponent_go_id: round.opponent_go_id ?? resolve(round.opponent),
  })) ?? null,
 }))};
}
