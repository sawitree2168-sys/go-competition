// สมัครหลายคนโดยสถาบัน: ราคาและรุ่นที่แนะนำ. The server works the total out again (gt_academy_batch_apply_v1) and refuses a different one.
import { divisionFit, divisionRange } from "./register-form.mjs";

const isFriendship = (d) => divisionRange(d.name)?.kind === "friendship";

/**
 * Divisions to offer first for this rank: the kyu/dan one that fits, then friendship. `rest` = the others.
 * @template {{name: string}} D
 * @param {D[]} divisions
 * @param {string|null} rank
 */
export function offer(divisions, rank) {
  const fit = divisions.filter((d) => divisionFit(d.name, rank) === "fit");
  const friendship = divisions.filter(isFriendship);
  const main = [...fit, ...friendship];
  return { fit, main, rest: divisions.filter((d) => !main.includes(d)) };
}

/**
 * One student's cost. `had` = names of divisions already entered in this event (system fee already paid there).
 * ค่าดูแลระบบคนละครั้งต่องาน · เฟรนชิพครบ 2 รุ่นลดครั้งเดียว (นับรุ่นที่สมัครไว้ก่อนด้วย)
 * @param {{name: string, fee: number|string|null}[]} picked
 * @param {{system?: number, pairDiscount?: number}} rules
 * @param {string[]} [had]
 */
export function entryCost(picked, rules, had = []) {
  const fee = picked.reduce((s, d) => s + (Number(d.fee) || 0), 0);
  const before = had.filter((name) => isFriendship({ name })).length;
  const now = picked.filter(isFriendship).length;
  const discount = now > 0 && before < 2 && before + now >= 2 ? Math.min(Number(rules.pairDiscount) || 0, fee) : 0;
  const system = picked.length && !had.length ? Number(rules.system) || 0 : 0;
  return { fee, discount, system, total: fee - discount + system };
}

/**
 * รุ่นคิวลงได้รุ่นเดียว: can this division go together with those (names)? Two friendship divisions can.
 * @param {string} name
 * @param {string[]} others
 * @param {boolean} [single]
 */
export const fitsWith = (name, others, single = false) => !single || others.every((o) => o === name || (isFriendship({ name }) && isFriendship({ name: o })));

/** Sum of entryCost over the students. */
export function groupTotal(costs) {
  return costs.reduce((a, c) => ({
    fee: a.fee + c.fee, discount: a.discount + c.discount, discounted: a.discounted + (c.discount > 0 ? 1 : 0),
    system: a.system + c.system, people: a.people + (c.system > 0 ? 1 : 0), total: a.total + c.total,
  }), { fee: 0, discount: 0, discounted: 0, system: 0, people: 0, total: 0 });
}
