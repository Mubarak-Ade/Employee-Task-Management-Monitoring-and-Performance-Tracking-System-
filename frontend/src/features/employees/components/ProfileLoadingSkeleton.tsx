export function ProfileLoadingSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-live="polite">
      <span className="sr-only">Loading profile…</span>
      <div className="h-36 animate-pulse rounded-md border border-border bg-card" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="h-64 animate-pulse rounded-md border border-border bg-card" />
        <div className="h-64 animate-pulse rounded-md border border-border bg-card" />
      </div>
    </div>
  );
}
