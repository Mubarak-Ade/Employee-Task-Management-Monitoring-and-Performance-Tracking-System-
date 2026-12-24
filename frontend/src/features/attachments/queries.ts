import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  deleteAttachment,
  downloadAttachmentFile,
  uploadAttachment,
} from "@/features/attachments/api";
import type { AttachmentMetadata } from "@/lib/api/types";
import { errorMessage } from "@/lib/utils";

export function useDownloadAttachmentMutation() {
  return useMutation({
    mutationFn: (attachment: AttachmentMetadata) => downloadAttachmentFile(attachment),
    onError: (error) => {
      toast.error(errorMessage(error, "Unable to download attachment"));
    },
  });
}

export function useUploadAttachmentsMutation(options?: {
  onUploaded?: (uploaded: AttachmentMetadata[]) => void;
}) {
  return useMutation({
    mutationFn: async (files: File[]) => {
      const uploaded: AttachmentMetadata[] = [];
      for (const file of files) {
        // Upload sequentially; each request carries a single file field.
        const metadata = await uploadAttachment(file);
        uploaded.push(metadata);
      }
      return uploaded;
    },
    onSuccess: (uploaded) => {
      options?.onUploaded?.(uploaded);
      toast.success(
        uploaded.length === 1
          ? "Attachment uploaded"
          : `${uploaded.length} attachments uploaded`,
      );
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Unable to upload attachment"));
    },
  });
}

export function useDeleteAttachmentMutation(options?: {
  onDeleted?: (attachment: AttachmentMetadata) => void;
}) {
  return useMutation({
    mutationFn: (attachment: AttachmentMetadata) => deleteAttachment(attachment.id),
    onSuccess: (_data, attachment) => {
      options?.onDeleted?.(attachment);
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Unable to remove attachment"));
    },
  });
}
