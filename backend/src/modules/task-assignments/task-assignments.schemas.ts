import { z } from "zod";
import { taskAssignmentInputSchema } from "../tasks/tasks.schemas.js";

const responsibilityTitleSchema = z.string().trim().min(1).max(200).nullable();
const responsibilityDescriptionSchema = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .nullable();
const reasonSchema = z.string().trim().min(1).max(2000);

export const assignmentIdParamsSchema = z.object({
  id: z.uuid(),
});

export const addTaskAssignmentsBodySchema = z.object({
  assignments: z.array(taskAssignmentInputSchema).min(1).max(100),
});

export const updateAssignmentBodySchema = z
  .object({
    responsibilityTitle: responsibilityTitleSchema.optional(),
    responsibilityDescription: responsibilityDescriptionSchema.optional(),
    assignmentType: z.enum(["shared", "individual"]).optional(),
    reason: reasonSchema.optional(),
  })
  .refine(
    (data) =>
      data.responsibilityTitle !== undefined ||
      data.responsibilityDescription !== undefined ||
      data.assignmentType !== undefined,
    { message: "At least one assignment field must be provided" },
  );

export const cancelAssignmentBodySchema = z.object({
  reason: reasonSchema,
});

export const reassignAssignmentBodySchema = z.object({
  employeeId: z.uuid(),
  responsibilityTitle: responsibilityTitleSchema.optional(),
  responsibilityDescription: responsibilityDescriptionSchema.optional(),
  assignmentType: z.enum(["shared", "individual"]).optional(),
  reason: reasonSchema,
});

export const updateAssignmentProgressBodySchema = z.object({
  progressPercent: z.number().int().min(0).max(100),
  note: z.string().trim().min(1).max(2000).optional(),
});

export type AssignmentIdParams = z.infer<typeof assignmentIdParamsSchema>;
export type AddTaskAssignmentsBody = z.infer<
  typeof addTaskAssignmentsBodySchema
>;
export type UpdateAssignmentBody = z.infer<typeof updateAssignmentBodySchema>;
export type CancelAssignmentBody = z.infer<typeof cancelAssignmentBodySchema>;
export type ReassignAssignmentBody = z.infer<
  typeof reassignAssignmentBodySchema
>;
export type UpdateAssignmentProgressBody = z.infer<
  typeof updateAssignmentProgressBodySchema
>;
