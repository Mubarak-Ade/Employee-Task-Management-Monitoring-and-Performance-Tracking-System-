import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
} from "lucide-react";
import {
  createColumnHelper,
  flexRender,
  tableFeatures,
  useTable,
  type RowData,
} from "@tanstack/react-table";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/stores/ui-store";
import { EmptyState, TableSkeleton } from "./page";

const features = tableFeatures({});

export interface DataTableColumn<TData extends RowData> {
  id: string;
  header: string;
  cell: (row: TData) => React.ReactNode;
  /** Enables client-side sorting for the rows currently on the page. */
  sortValue?: (row: TData) => string | number;
  headerClassName?: string;
  cellClassName?: string;
  align?: "left" | "right" | "center";
}

export interface DataTableProps<TData extends RowData> {
  columns: DataTableColumn<TData>[];
  data: TData[];
  getRowId?: (row: TData) => string;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIcon?: React.ReactNode;
  emptyAction?: React.ReactNode;
  compact?: boolean;
  minWidthClass?: string;
  footer?: React.ReactNode;
  caption?: string;
}

type SortState = { id: string; desc: boolean } | null;

export function DataTable<TData extends RowData>({
  columns,
  data,
  getRowId,
  loading = false,
  emptyTitle = "No records found",
  emptyDescription,
  emptyIcon,
  emptyAction,
  compact,
  minWidthClass = "min-w-[760px]",
  footer,
  caption,
}: DataTableProps<TData>) {
  const compactPreference = useUIStore((state) => state.compactTables);
  const isCompact = compact ?? compactPreference;
  const [sorting, setSorting] = React.useState<SortState>(null);

  const sortedData = React.useMemo(() => {
    if (!sorting) return data;
    const column = columns.find((candidate) => candidate.id === sorting.id);
    if (!column?.sortValue) return data;
    const factor = sorting.desc ? -1 : 1;
    return [...data].sort((a, b) => {
      const left = column.sortValue?.(a) ?? "";
      const right = column.sortValue?.(b) ?? "";
      if (typeof left === "number" && typeof right === "number") {
        return (left - right) * factor;
      }
      return String(left).localeCompare(String(right), undefined, { numeric: true }) * factor;
    });
  }, [columns, data, sorting]);

  const tableColumns = React.useMemo(() => {
    const helper = createColumnHelper<typeof features, TData>();
    return columns.map((column) =>
      helper.display({
        id: column.id,
        header: column.header,
        cell: (context) => column.cell(context.row.original),
      }),
    );
  }, [columns]);

  const table = useTable({
    features,
    columns: tableColumns,
    data: sortedData,
    getRowId: getRowId ? (row) => getRowId(row) : undefined,
  });

  const rows = table.getRowModel().rows;
  const hasRows = rows.length > 0;
  const cellPadding = isCompact ? "py-2" : "py-3";
  const headerPadding = isCompact ? "py-2.5" : "py-3";

  const handleSort = (column: DataTableColumn<TData>) => {
    if (!column.sortValue) return;
    setSorting((current) => {
      if (current?.id !== column.id) return { id: column.id, desc: false };
      if (!current.desc) return { id: column.id, desc: true };
      return null;
    });
  };

  return (
    <div className="w-full">
      <div className="w-full overflow-x-auto">
        {caption ? <span className="sr-only">{caption}</span> : null}
        <table className={cn("w-full border-collapse text-left", minWidthClass)}>
          <thead className="border-b border-border bg-surface-secondary">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const column = columns.find((candidate) => candidate.id === header.column.id);
                  if (!column) return null;
                  const alignment =
                    column.align === "right" ? "text-right" : column.align === "center" ? "text-center" : "text-left";
                  const isSorted = sorting?.id === column.id;
                  const ariaSort = isSorted ? (sorting?.desc ? "descending" : "ascending") : column.sortValue ? "none" : undefined;
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={ariaSort}
                      className={cn(
                        "px-4 font-label text-label-md text-secondary-foreground first:pl-5 last:pr-5",
                        headerPadding,
                        alignment,
                        column.headerClassName,
                      )}
                    >
                      {column.sortValue ? (
                        <button
                          type="button"
                          onClick={() => handleSort(column)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-sm font-label text-label-md transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isSorted && "text-foreground",
                          )}
                        >
                          {column.header}
                          {isSorted ? (
                            sorting?.desc ? (
                              <ArrowDown className="size-3.5" aria-hidden="true" />
                            ) : (
                              <ArrowUp className="size-3.5" aria-hidden="true" />
                            )
                          ) : (
                            <ArrowUpDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
                          )}
                        </button>
                      ) : (
                        column.header
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-border">
            {loading ? (
              <TableSkeleton rows={5} columns={columns.length} />
            ) : hasRows ? (
              rows.map((row) => (
                <tr key={row.id} className="transition-colors hover:bg-surface-hover">
                  {row.getAllCells().map((cell) => {
                    const column = columns.find((candidate) => candidate.id === cell.column.id);
                    if (!column) return null;
                    const alignment =
                      column.align === "right" ? "text-right" : column.align === "center" ? "text-center" : "text-left";
                    return (
                      <td
                        key={cell.id}
                        className={cn(
                          "px-4 align-middle font-body text-body-sm text-foreground first:pl-5 last:pr-5",
                          cellPadding,
                          alignment,
                          column.cellClassName,
                        )}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                </tr>
              ))
            ) : null}
          </tbody>
        </table>
      </div>
      {!loading && !hasRows ? (
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          icon={emptyIcon}
          action={emptyAction}
        />
      ) : null}
      {footer}
    </div>
  );
}
