import { Download, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDownloadAttachmentMutation } from "@/features/attachments/queries";
import type { AttachmentMetadata } from "@/lib/api/types";
import { cn, formatFileSize } from "@/lib/utils";

export interface AttachmentListProps {
  attachments: AttachmentMetadata[];
  className?: string;
  emptyLabel?: string;
}

export function AttachmentList({
  attachments,
  className,
  emptyLabel = "No attachments",
}: AttachmentListProps) {
  const downloadMutation = useDownloadAttachmentMutation();

  if (attachments.length === 0) {
    return (
      <p className={cn("font-body text-body-sm text-muted-foreground", className)}>
        {emptyLabel}
      </p>
    );
  }

  const downloadingId = downloadMutation.isPending
    ? downloadMutation.variables?.id ?? null
    : null;

  return (
    <ul className={cn("flex flex-col gap-2", className)}>
      {attachments.map((attachment) => (
        <li
          key={attachment.id}
          className="flex items-center justify-between gap-3 rounded-sm border border-border bg-surface-secondary/60 px-3 py-2"
        >
          <span className="flex min-w-0 items-center gap-2">
            <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block truncate font-body text-body-sm text-foreground">
                {attachment.fileName}
              </span>
              <span className="block text-label-sm text-muted-foreground">
                {formatFileSize(attachment.fileSize)}
              </span>
            </span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Download ${attachment.fileName}`}
            disabled={downloadingId === attachment.id}
            onClick={() => downloadMutation.mutate(attachment)}
          >
            {downloadingId === attachment.id ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Download aria-hidden="true" />
            )}
          </Button>
        </li>
      ))}
    </ul>
  );
}
