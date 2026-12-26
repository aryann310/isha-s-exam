// Shown instantly while an admin page loads its data.
export default function AdminLoading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="skeleton h-12 w-64 bg-slate-200" />
      <div className="skeleton mt-3 h-5 w-80 max-w-full rounded-full bg-slate-200" />
      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="skeleton h-36 rounded-3xl bg-card" />
        ))}
      </div>
      <div className="skeleton mt-6 h-96 rounded-3xl bg-card" />
    </div>
  );
}
