export function EmployeeDetailSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-4 lg:grid-cols-3"
      aria-label="Loading employee"
    >
      <div className="h-48 animate-pulse rounded-md border border-border bg-card lg:col-span-1" />
      <div className="h-64 animate-pulse rounded-md border border-border bg-card lg:col-span-2" />
    </div>
  );
}
