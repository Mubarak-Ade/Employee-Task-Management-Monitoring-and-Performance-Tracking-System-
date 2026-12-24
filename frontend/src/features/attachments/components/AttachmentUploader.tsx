import * as React from "react";
import { FileText, Loader2, Paperclip, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  useDeleteAttachmentMutation,
  useUploadAttachmentsMutation,
} from "@/features/attachments/queries";
import type { AttachmentMetadata } from "@/lib/api/types";
import { cn, formatFileSize } from "@/lib/utils";

export interface AttachmentUploaderProps {
  value: AttachmentMetadata[];
  onChange: (next: AttachmentMetadata[]) => void;
  disabled?: boolean;
  label?: string;
  hint?: string;
}

export function AttachmentUploader({
  value,
  onChange,
  disabled = false,
  label = "Attach files",
  hint = "Upload supporting documents. Accepted upload size is enforced by the server.",
}: AttachmentUploaderProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = React.useState(false);

  const uploadMutation = useUploadAttachmentsMutation({
    onUploaded: (uploaded) => onChange([...value, ...uploaded]),
  });
  const deleteMutation = useDeleteAttachmentMutation({
    onDeleted: (attachment) =>
      onChange(value.filter((item) => item.id !== attachment.id)),
  });

  const uploading = uploadMutation.isPending;
  const removingId = deleteMutation.isPending
    ? deleteMutation.variables?.id ?? null
    : null;

  const handleFiles = (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    uploadMutation.mutate(list, {
      onSettled: () => {
        if (inputRef.current) inputRef.current.value = "";
      },
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="font-label text-label-md text-foreground">{label}</span>
      <div
        onDragOver={(event) => {
          if (disabled) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (disabled || uploading) return;
          handleFiles(event.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-sm border border-dashed border-border bg-surface-secondary/40 px-4 py-5 text-center transition-colors",
          dragging && "border-primary bg-primary-tint",
          disabled && "opacity-60",
        )}
      >
        <Paperclip className="size-5 text-muted-foreground" aria-hidden="true" />
        <p className="font-body text-body-sm text-secondary-foreground">
          {uploading ? "Uploading…" : "Drag files here or choose from your device."}
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          className="sr-only"
          disabled={disabled || uploading}
          onChange={(event) => {
            if (event.target.files) handleFiles(event.target.files);
          }}
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
        >
          {uploading ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Upload aria-hidden="true" />
          )}
          {uploading ? "Uploading…" : "Choose files"}
        </Button>
        <p className="max-w-md text-label-sm text-muted-foreground">{hint}</p>
      </div>
      {value.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {value.map((attachment) => (
            <li
              key={attachment.id}
              className="flex items-center justify-between gap-3 rounded-sm border border-border bg-card px-3 py-2"
            >
              <span className="flex min-w-0 items-center gap-2">
                <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate font-body text-body-sm text-foreground">
                  {attachment.fileName}
                </span>
                <span className="shrink-0 text-label-sm text-muted-foreground">
                  {formatFileSize(attachment.fileSize)}
                </span>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${attachment.fileName}`}
                disabled={disabled || removingId === attachment.id}
                onClick={() => deleteMutation.mutate(attachment)}
              >
                {removingId === attachment.id ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                  <X aria-hidden="true" />
                )}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
