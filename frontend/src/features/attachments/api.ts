import { apiRequest, downloadApiFile } from "@/lib/api/client";
import type { AttachmentMetadata } from "@/lib/api/types";

export async function uploadAttachment(file: File): Promise<AttachmentMetadata> {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest<AttachmentMetadata>("/attachments", {
    method: "POST",
    body: formData,
  });
}

export async function deleteAttachment(id: string): Promise<void> {
  await apiRequest<void>(`/attachments/${id}`, { method: "DELETE" });
}

export async function downloadAttachmentFile(
  attachment: Pick<AttachmentMetadata, "id" | "fileName">,
): Promise<void> {
  const result = await downloadApiFile(`/attachments/${attachment.id}/download`);
  if (result.url) {
    window.open(result.url, "_blank", "noopener,noreferrer");
    return;
  }
  if (!result.blob) return;
  const url = URL.createObjectURL(result.blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = result.fileName || attachment.fileName || "attachment";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
