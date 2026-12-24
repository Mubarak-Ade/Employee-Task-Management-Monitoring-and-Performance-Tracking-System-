import { z } from "zod";

export const employeeFormSchema = z
  .object({
    firstName: z.string().trim().min(1, "First name is required.").max(100),
    lastName: z.string().trim().min(1, "Last name is required.").max(100),
    email: z
      .string()
      .trim()
      .min(1, "Email address is required.")
      .email("Enter a valid email address."),
    role: z.enum(["super_admin", "supervisor", "staff"]),
    departmentId: z.string(),
    isActive: z.boolean(),
  })
  .superRefine((values, context) => {
    if (values.role !== "super_admin" && !values.departmentId) {
      context.addIssue({
        code: "custom",
        path: ["departmentId"],
        message: "A department is required for supervisors and staff.",
      });
    }
  });

export type EmployeeFormValues = z.infer<typeof employeeFormSchema>;
