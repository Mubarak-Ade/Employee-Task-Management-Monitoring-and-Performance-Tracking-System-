import { z } from "zod";

export const departmentSchema = z.object({
  name: z.string().trim().min(1, "Department name is required.").max(100),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, "Department code is required.")
    .max(30)
    .regex(/^[A-Z0-9_-]+$/, "Use uppercase letters, numbers, hyphens or underscores."),
  description: z.string().trim().max(2000, "Description must be 2000 characters or fewer."),
  managerId: z.string(),
  isActive: z.boolean(),
});

export type DepartmentFormValues = z.infer<typeof departmentSchema>;
