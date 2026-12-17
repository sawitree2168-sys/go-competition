export default function TabLoading({title}:{title:string}) {
  return <main role="status" aria-live="polite" className="mx-auto w-full max-w-6xl px-4 pt-6">
    <div className="rounded-xl bg-blue-950 px-4 py-3 font-semibold text-white">{title}</div>
    <p className="my-4 text-sm">กำลังโหลดข้อมูล…</p>
    <div aria-hidden="true" className="grid gap-3 motion-safe:animate-pulse">
      {[1,2,3].map(i=><div key={i} className="h-16 rounded-xl bg-slate-200"/>)}
    </div>
  </main>;
}
