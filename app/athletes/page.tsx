import { permanentRedirect } from 'next/navigation';

export default async function AthletesPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ['q', 'page', 'view', 'size', 'level']) {
    const value = params[key];
    if (typeof value === 'string') query.set(key, value);
  }
  permanentRedirect(`/dan${query.size ? `?${query}` : ''}`);
}
