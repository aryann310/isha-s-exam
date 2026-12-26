/** Shown the moment a student page is opened, while its data loads. */
export function PageSkeleton() {
  return (
    <main data-loading aria-busy="true" aria-label="Loading" className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-10 sm:px-6 sm:py-14">
      <div className="skeleton h-12 w-2/3 max-w-md" />
      <div className="skeleton h-5 w-full max-w-xl" />
      <div className="skeleton h-56 w-full rounded-3xl!" />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="skeleton h-40" />
        <div className="skeleton h-40" />
        <div className="skeleton h-40" />
      </div>
    </main>
  );
}
