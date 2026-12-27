import path from "node:path";
import type { Readable } from "node:stream";
import { randomUUID } from "node:crypto";
import { fileTypeFromBuffer } from "file-type";
import { env } from "../../app/config/env.js";
import { AppError } from "../../shared/errors/app-error.js";
import { logger } from "../../shared/utils/logger.js";
import { PERMISSIONS, roleHasPermission } from "../auth/auth.permissions.js";
import { canViewAttachment } from "../auth/auth.policies.js";
import type { AuthenticatedUser } from "../auth/auth.types.js";
import {
  attachmentAlreadyLinked,
  attachmentFileRequired,
  attachmentNotFound,
  attachmentNotOwned,
  attachmentTooLarge,
  attachmentUnsupportedType,
  forbidden,
} from "../tasks/task-errors.js";
import * as attachmentsRepository from "./attachments.repository.js";
import {
  getAllowedUploadMimeTypes,
  getFileStorage,
} from "./storage.js";
import type { AttachmentMetadata } from "./attachments.repository.js";

const MAX_FILE_NAME_LENGTH = 255;

function sanitizeFileName(originalName: string): string {
  const normalized = originalName.replace(/\\/g, "/");
  const baseName = path.posix.basename(normalized);
  const cleaned = baseName
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();

  if (cleaned.length === 0) {
    return "attachment";
  }

  return cleaned.slice(0, MAX_FILE_NAME_LENGTH);
}

async function deleteStoredObjectBestEffort(storageKey: string): Promise<void> {
  try {
    await getFileStorage().deleteObject(storageKey);
  } catch (error) {
    logger.warn(
      { err: error },
      "Failed to delete attachment object from storage",
    );
  }
}

async function assertCanAccessAttachment(
  actor: AuthenticatedUser,
  attachment: attachmentsRepository.AttachmentRow,
): Promise<void> {
  const context =
    await attachmentsRepository.loadAttachmentAccessContext(attachment);

  if (!canViewAttachment(actor, attachment, context)) {
    throw forbidden("You do not have permission to access this attachment");
  }
}

export async function uploadAttachment(
  actor: AuthenticatedUser,
  file: Express.Multer.File | undefined,
): Promise<AttachmentMetadata> {
  if (!roleHasPermission(actor.role, PERMISSIONS.ATTACHMENTS_UPLOAD)) {
    throw forbidden();
  }

  if (!file) {
    throw attachmentFileRequired();
  }

  if (file.buffer.byteLength === 0) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Attachment file must not be empty",
    );
  }

  if (file.buffer.byteLength > env.UPLOAD_MAX_BYTES) {
    throw attachmentTooLarge();
  }

  const detectedType = await fileTypeFromBuffer(file.buffer);
  if (
    !detectedType ||
    !getAllowedUploadMimeTypes().has(detectedType.mime.toLowerCase())
  ) {
    throw attachmentUnsupportedType();
  }

  const fileName = sanitizeFileName(file.originalname);
  const storageKey = `attachments/${randomUUID()}.${detectedType.ext}`;
  const storage = getFileStorage();

  await storage.putObject({
    key: storageKey,
    body: file.buffer,
    contentType: detectedType.mime,
  });

  try {
    const row = await attachmentsRepository.createAttachment({
      uploadedBy: actor.id,
      fileName,
      storageKey,
      mimeType: detectedType.mime,
      fileSize: file.buffer.byteLength,
    });
    return attachmentsRepository.toAttachmentMetadata(row);
  } catch (error) {
    await deleteStoredObjectBestEffort(storageKey);
    throw error;
  }
}

export async function getAttachmentMetadata(
  actor: AuthenticatedUser,
  attachmentId: string,
): Promise<AttachmentMetadata> {
  if (!roleHasPermission(actor.role, PERMISSIONS.ATTACHMENTS_VIEW)) {
    throw forbidden();
  }

  const attachment =
    await attachmentsRepository.findAttachmentById(attachmentId);
  if (!attachment) {
    throw attachmentNotFound();
  }

  await assertCanAccessAttachment(actor, attachment);
  return attachmentsRepository.toAttachmentMetadata(attachment);
}

export type AttachmentDownloadResult =
  | {
      type: "stream";
      stream: Readable;
      fileName: string;
      mimeType: string;
      fileSize: number;
    }
  | {
      type: "signed_url";
      url: string;
      expiresInSeconds: number;
    };

export async function downloadAttachment(
  actor: AuthenticatedUser,
  attachmentId: string,
): Promise<AttachmentDownloadResult> {
  if (!roleHasPermission(actor.role, PERMISSIONS.ATTACHMENTS_VIEW)) {
    throw forbidden();
  }

  const attachment =
    await attachmentsRepository.findAttachmentById(attachmentId);
  if (!attachment) {
    throw attachmentNotFound();
  }

  await assertCanAccessAttachment(actor, attachment);

  const storage = getFileStorage();
  if (typeof storage.getObjectStream === "function") {
    const stream = await storage.getObjectStream(attachment.storageKey);
    return {
      type: "stream",
      stream,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      fileSize: attachment.fileSize,
    };
  }

  const url = await storage.getSignedUrl(
    attachment.storageKey,
    env.CLOUDINARY_SIGNED_URL_TTL_SECONDS,
  );
  return {
    type: "signed_url",
    url,
    expiresInSeconds: env.CLOUDINARY_SIGNED_URL_TTL_SECONDS,
  };
}

export async function deleteAttachment(
  actor: AuthenticatedUser,
  attachmentId: string,
): Promise<void> {
  if (!roleHasPermission(actor.role, PERMISSIONS.ATTACHMENTS_UPLOAD)) {
    throw forbidden();
  }

  const outcome = await attachmentsRepository.deleteUnlinkedAttachment({
    id: attachmentId,
    actorId: actor.id,
  });

  if (outcome.type === "not_found") {
    throw attachmentNotFound();
  }
  if (outcome.type === "not_owned") {
    throw attachmentNotOwned();
  }
  if (outcome.type === "linked") {
    throw attachmentAlreadyLinked();
  }

  await deleteStoredObjectBestEffort(outcome.attachment.storageKey);
}
