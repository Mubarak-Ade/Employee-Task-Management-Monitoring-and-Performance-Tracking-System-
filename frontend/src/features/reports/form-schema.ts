import { z } from "zod";
import { toDateInputValue } from "@/lib/utils";

const entrySchema = z.object({
  assignmentId: z.string().min(1, "Select one of your assignments."),
  activitySummary: z
    .string()
    .trim()
    .min(1, "Describe the activity performed for this assignment.")
    .max(5000, "Activity summary must be 5000 characters or fewer."),
});

export const dailyReportFormSchema = z
  .object({
    reportDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Select a valid report date."),
    accomplishments: z
      .string()
      .trim()
      .max(10000, "Accomplishments must be 10000 characters or fewer."),
    challenges: z
      .string()
      .trim()
      .max(5000, "Challenges must be 5000 characters or fewer."),
    outstandingActivities: z
      .string()
      .trim()
      .max(5000, "Outstanding activities must be 5000 characters or fewer."),
    remarks: z
      .string()
      .trim()
      .max(5000, "Remarks must be 5000 characters or fewer."),
    entries: z
      .array(entrySchema)
      .max(100, "At most 100 assignment entries are allowed."),
  })
  .superRefine((values, context) => {
    if (values.reportDate > toDateInputValue()) {
      context.addIssue({
        code: "custom",
        path: ["reportDate"],
        message: "Report date cannot be in the future.",
      });
    }
    const seen = new Set<string>();
    values.entries.forEach((entry, index) => {
      if (entry.assignmentId) {
        if (seen.has(entry.assignmentId)) {
          context.addIssue({
            code: "custom",
            path: ["entries", index, "assignmentId"],
            message: "This assignment is already included in the report.",
          });
        }
        seen.add(entry.assignmentId);
      }
    });
  });

export type DailyReportFormValues = z.infer<typeof dailyReportFormSchema>;

export interface SaveDailyReportVariables {
  values: DailyReportFormValues;
  submit: boolean;
  attachmentIds: string[];
}
