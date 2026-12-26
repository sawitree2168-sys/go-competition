import { unstable_cache } from "next/cache";

/**
 * unstable_cache for lists whose numbers must agree with the database.
 * `revalidate` alone does not limit age: the first visitor after a quiet day is given yesterday's copy while a new one
 * loads behind the page (athlete cards said "ชนะ 0 แพ้ 0" while the profile said 3–1, 26 Dec 2026).
 * Here a copy older than `maxAge` seconds is reloaded before it is shown; if that reload fails, the old copy is used.
 */
export function freshCache<A extends unknown[], T>(load: (...args: A) => Promise<T>, key: string[], { revalidate, maxAge }: { revalidate: number; maxAge: number }) {
  const cached = unstable_cache(async (...args: A) => ({ at: Date.now(), value: await load(...args) }), key, { revalidate });
  return async (...args: A): Promise<T> => {
    const copy = await cached(...args);
    if (Date.now() - copy.at <= maxAge * 1000) return copy.value;
    return load(...args).catch(() => copy.value);
  };
}
