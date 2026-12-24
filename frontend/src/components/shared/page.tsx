// Compatibility barrel for shared page building blocks. Each component lives
// in its own focused file.
export { PageContainer } from "./page-container";
export { PageHeader, type PageHeaderProps } from "./page-header";
export { TableSkeleton } from "./table-skeleton";
export { PageLoading } from "./page-loading";
export { EmptyState, type EmptyStateProps } from "./empty-state";
export { ErrorState, type ErrorStateProps } from "./error-state";
export { Pagination, type PaginationProps } from "./pagination";
export { SummaryCard } from "./summary-card";
export { DetailGrid } from "./detail-grid";
export { useTimestampFormatter } from "./use-timestamp-formatter";
