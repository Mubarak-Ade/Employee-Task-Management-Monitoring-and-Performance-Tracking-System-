import type { RequestHandler } from "express";
import { Router } from "express";
import multer from "multer";
import { env } from "../../app/config/env.js";
import { validateParams } from "../../app/middleware/validate.js";
import { AppError } from "../../shared/errors/app-error.js";
import { requireAuth, requirePermission } from "../auth/auth.middleware.js";
import { PERMISSIONS } from "../auth/auth.permissions.js";
import { attachmentTooLarge } from "../tasks/task-errors.js";
import {
  deleteAttachment,
  downloadAttachment,
  getAttachmentMetadata,
  uploadAttachment,
} from "./attachments.controller.js";
import { attachmentIdParamsSchema } from "./attachments.schemas.js";

const uploadSingleFile = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.UPLOAD_MAX_BYTES,
    files: 1,
  },
}).single("file");

const parseUpload: RequestHandler = (req, res, next) => {
  uploadSingleFile(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }

    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        next(attachmentTooLarge());
        return;
      }

      if (err.code === "LIMIT_UNEXPECTED_FILE") {
        next(
          new AppError(
            400,
            "VALIDATION_ERROR",
            'Upload the file using the multipart field name "file"',
          ),
        );
        return;
      }

      next(
        new AppError(
          400,
          "VALIDATION_ERROR",
          err.message || "Invalid multipart upload",
        ),
      );
      return;
    }

    next(err);
  });
};

export const attachmentsRouter = Router();

attachmentsRouter.use(requireAuth);

attachmentsRouter.post(
  "/",
  requirePermission(PERMISSIONS.ATTACHMENTS_UPLOAD),
  parseUpload,
  uploadAttachment,
);

attachmentsRouter.get(
  "/:id",
  requirePermission(PERMISSIONS.ATTACHMENTS_VIEW),
  validateParams(attachmentIdParamsSchema),
  getAttachmentMetadata,
);

attachmentsRouter.get(
  "/:id/download",
  requirePermission(PERMISSIONS.ATTACHMENTS_VIEW),
  validateParams(attachmentIdParamsSchema),
  downloadAttachment,
);

attachmentsRouter.delete(
  "/:id",
  requirePermission(PERMISSIONS.ATTACHMENTS_UPLOAD),
  validateParams(attachmentIdParamsSchema),
  deleteAttachment,
);
