import { z } from "zod";

export const attachmentIdParamsSchema = z.object({
  id: z.uuid(),
});

export type AttachmentIdParams = z.infer<typeof attachmentIdParamsSchema>;

export const attachmentIdsSchema = z
  .array(z.uuid())
  .max(20)
  .refine((ids) => new Set(ids).size === ids.length, {
    message: "Duplicate attachment ids are not allowed",
  });
