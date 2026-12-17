import { z } from "zod";

const departmentNameSchema = z.string().trim().min(1).max(100);
const departmentCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(1)
  .max(30)
  .regex(
    /^[A-Z0-9_-]+$/,
    "Code may contain uppercase letters, numbers, hyphens and underscores",
  );
const descriptionSchema = z.string().trim().max(2000).nullable();
const booleanQuerySchema = z
  .enum(["true", "false"])
  .transform((value) => value === "true");

export const createDepartmentBodySchema = z.object({
  name: departmentNameSchema,
  code: departmentCodeSchema,
  description: descriptionSchema.optional(),
  managerId: z.uuid().nullable().optional(),
  isActive: z.boolean().optional(),
});

export const updateDepartmentBodySchema = z
  .object({
    name: departmentNameSchema.optional(),
    code: departmentCodeSchema.optional(),
    description: descriptionSchema.optional(),
    managerId: z.uuid().nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export const listDepartmentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  isActive: booleanQuerySchema.optional(),
  search: z.string().trim().min(1).max(100).optional(),
});

export const departmentIdParamsSchema = z.object({
  id: z.uuid(),
});

export type CreateDepartmentBody = z.infer<typeof createDepartmentBodySchema>;
export type UpdateDepartmentBody = z.infer<typeof updateDepartmentBodySchema>;
export type ListDepartmentsQuery = z.infer<typeof listDepartmentsQuerySchema>;
export type DepartmentIdParams = z.infer<typeof departmentIdParamsSchema>;
