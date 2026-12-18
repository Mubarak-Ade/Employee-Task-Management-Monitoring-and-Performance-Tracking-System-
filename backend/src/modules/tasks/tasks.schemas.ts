import { z } from "zod";

export const taskPrioritySchema = z.enum([
  "low",
  "medium",
  "high",
  "critical",
]);
export const taskStatusSchema = z.enum(["active", "completed", "cancelled"]);
export const responsibilityModeSchema = z.enum([
  "shared",
  "individual",
  "mixed",
]);
export const assignmentTypeSchema = z.enum(["shared", "individual"]);

const titleSchema = z.string().trim().min(1).max(200);
const descriptionSchema = z.string().trim().min(1).max(5000);
const referenceSchema = z.string().trim().max(100).nullable().optional();
const containerSchema = z.string().trim().max(50).nullable().optional();
const deadlineSchema = z.coerce
  .date()
  .refine(
    (date) => !Number.isNaN(date.getTime()) && date.getTime() > Date.now(),
    "Deadline must be in the future",
  );

export const taskAssignmentInputSchema = z.object({
  employeeId: z.uuid(),
  responsibilityTitle: z.string().trim().min(1).max(200).optional(),
  responsibilityDescription: z.string().trim().min(1).max(2000).optional(),
  assignmentType: assignmentTypeSchema.optional(),
});

export const createTaskBodySchema = z.object({
  title: titleSchema,
  description: descriptionSchema,
  priority: taskPrioritySchema,
  responsibilityMode: responsibilityModeSchema,
  deadline: deadlineSchema,
  clientReference: referenceSchema,
  shipmentReference: referenceSchema,
  containerNumber: containerSchema,
  warehouseReference: referenceSchema,
  assignments: z.array(taskAssignmentInputSchema).min(1).max(100),
});

export const updateTaskBodySchema = z
  .object({
    title: titleSchema.optional(),
    description: descriptionSchema.optional(),
    priority: taskPrioritySchema.optional(),
    deadline: deadlineSchema.optional(),
    reason: z.string().trim().min(1).max(2000).optional(),
    clientReference: referenceSchema,
    shipmentReference: referenceSchema,
    containerNumber: containerSchema,
    warehouseReference: referenceSchema,
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.description !== undefined ||
      data.priority !== undefined ||
      data.deadline !== undefined ||
      data.clientReference !== undefined ||
      data.shipmentReference !== undefined ||
      data.containerNumber !== undefined ||
      data.warehouseReference !== undefined,
    { message: "At least one field must be provided" },
  )
  .superRefine((data, ctx) => {
    if (data.deadline !== undefined && data.reason === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "A reason is required when changing the deadline",
        path: ["reason"],
      });
    }
  });

export const cancelTaskBodySchema = z.object({
  reason: z.string().trim().min(1).max(2000),
});

export const listTasksQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  search: z.string().trim().min(1).max(100).optional(),
});

export const taskIdParamsSchema = z.object({
  id: z.uuid(),
});

export type CreateTaskBody = z.infer<typeof createTaskBodySchema>;
export type UpdateTaskBody = z.infer<typeof updateTaskBodySchema>;
export type CancelTaskBody = z.infer<typeof cancelTaskBodySchema>;
export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;
export type TaskIdParams = z.infer<typeof taskIdParamsSchema>;
export type TaskAssignmentInput = z.infer<typeof taskAssignmentInputSchema>;
