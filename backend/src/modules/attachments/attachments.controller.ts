import type { Request, Response } from "express";
import { pipeline } from "node:stream/promises";
import {
  sendCreated,
  sendNoContent,
  sendSuccess,
} from "../../shared/http/api-response.js";
import type { AttachmentIdParams } from "./attachments.schemas.js";
import {
  deleteAttachment as deleteAttachmentService,
  downloadAttachment as downloadAttachmentService,
  getAttachmentMetadata as getAttachmentMetadataService,
  uploadAttachment as uploadAttachmentService,
} from "./attachments.service.js";

function encodeRfc5987Value(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function buildContentDisposition(fileName: string): string {
  const fallback = fileName
    .replace(/[^\x20-\x7e]/g, "_")
    .replace(/["\\]/g, "_");
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeRfc5987Value(fileName)}`;
}

export async function uploadAttachment(
  req: Request,
  res: Response,
): Promise<void> {
  const metadata = await uploadAttachmentService(req.user!, req.file);
  sendCreated(res, metadata);
}

export async function getAttachmentMetadata(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as AttachmentIdParams;
  const metadata = await getAttachmentMetadataService(req.user!, id);
  sendSuccess(res, metadata);
}

export async function downloadAttachment(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as AttachmentIdParams;
  const result = await downloadAttachmentService(req.user!, id);

  if (result.type === "signed_url") {
    sendSuccess(res, {
      url: result.url,
      expiresInSeconds: result.expiresInSeconds,
    });
    return;
  }

  res.status(200);
  res.setHeader("Content-Type", result.mimeType);
  res.setHeader("Content-Length", String(result.fileSize));
  res.setHeader(
    "Content-Disposition",
    buildContentDisposition(result.fileName),
  );
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  try {
    await pipeline(result.stream, res);
  } catch (error) {
    if (!res.headersSent) {
      throw error;
    }
    res.destroy();
  }
}

export async function deleteAttachment(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.validatedParams as AttachmentIdParams;
  await deleteAttachmentService(req.user!, id);
  sendNoContent(res);
}
