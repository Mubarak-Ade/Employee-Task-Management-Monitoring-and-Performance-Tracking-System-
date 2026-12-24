export function PageLoading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex flex-col gap-6" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <div className="flex flex-col gap-2">
        <div className="h-8 w-56 animate-pulse rounded-sm bg-surface-secondary" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded-sm bg-surface-secondary" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-28 animate-pulse rounded-md border border-border bg-card" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-md border border-border bg-card" />
    </div>
  );
}
