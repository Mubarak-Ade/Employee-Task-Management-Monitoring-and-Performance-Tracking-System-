import { useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FormError } from "@/components/shared/form-error";
import { FormField } from "@/components/shared/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useUpdateTaskMutation } from "@/features/tasks/queries";
import type { TaskRecord } from "@/lib/api/types";
import { errorMessage, toDateTimeLocalValue } from "@/lib/utils";

function buildEditTaskSchema(task: TaskRecord) {
  const initialDeadline = toDateTimeLocalValue(task.currentDeadline);
  return z
    .object({
      title: z.string().trim().min(1, "Task title is required.").max(200, "Task title must be 200 characters or fewer."),
      description: z
        .string()
        .trim()
        .min(1, "Task description is required.")
        .max(5000, "Task description must be 5000 characters or fewer."),
      priority: z.enum(["low", "medium", "high", "critical"]),
      deadline: z.string().min(1, "Deadline is required."),
      reason: z.string().trim().max(2000, "Reason must be 2000 characters or fewer."),
      clientReference: z.string().trim().max(100, "Client reference must be 100 characters or fewer."),
      shipmentReference: z.string().trim().max(100, "Shipment reference must be 100 characters or fewer."),
      containerNumber: z.string().trim().max(50, "Container number must be 50 characters or fewer."),
      warehouseReference: z.string().trim().max(100, "Warehouse reference must be 100 characters or fewer."),
    })
    .superRefine((values, context) => {
      if (values.deadline === initialDeadline) return;
      const date = new Date(values.deadline);
      if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
        context.addIssue({
          code: "custom",
          path: ["deadline"],
          message: "New deadline must be a valid future date and time.",
        });
      }
      if (!values.reason) {
        context.addIssue({
          code: "custom",
          path: ["reason"],
          message: "A reason is required when extending the deadline.",
        });
      }
    });
}

type EditTaskValues = z.infer<ReturnType<typeof buildEditTaskSchema>>;

export function EditTaskDialog({
  open,
  onOpenChange,
  task,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: TaskRecord;
}) {
  const schema = useMemo(() => buildEditTaskSchema(task), [task]);
  const initialDeadline = toDateTimeLocalValue(task.currentDeadline);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<EditTaskValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: task.title,
      description: task.description,
      priority: task.priority,
      deadline: initialDeadline,
      reason: "",
      clientReference: task.clientReference ?? "",
      shipmentReference: task.shipmentReference ?? "",
      containerNumber: task.containerNumber ?? "",
      warehouseReference: task.warehouseReference ?? "",
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        title: task.title,
        description: task.description,
        priority: task.priority,
        deadline: toDateTimeLocalValue(task.currentDeadline),
        reason: "",
        clientReference: task.clientReference ?? "",
        shipmentReference: task.shipmentReference ?? "",
        containerNumber: task.containerNumber ?? "",
        warehouseReference: task.warehouseReference ?? "",
      });
    }
  }, [open, task, reset]);

  const mutation = useUpdateTaskMutation({
    onSuccess: () => onOpenChange(false),
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}>
      <DialogContent className="max-w-2xl">
        <form
          onSubmit={handleSubmit((values) =>
            mutation.mutate({ task, values, initialDeadline }),
          )}
          noValidate
        >
          <DialogHeader>
            <DialogTitle>Edit Task</DialogTitle>
            <DialogDescription>
              Update task details. Changing the deadline requires a reason and extends the deadline
              for every assignee.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <FormError message={mutation.error ? errorMessage(mutation.error) : null} />
            <FormField label="Task title" htmlFor="edit-task-title" error={errors.title?.message} required>
              <Input
                id="edit-task-title"
                disabled={mutation.isPending}
                aria-invalid={errors.title ? true : undefined}
                {...register("title")}
              />
            </FormField>
            <FormField
              label="Description"
              htmlFor="edit-task-description"
              error={errors.description?.message}
              required
            >
              <Textarea
                id="edit-task-description"
                rows={4}
                disabled={mutation.isPending}
                aria-invalid={errors.description ? true : undefined}
                {...register("description")}
              />
            </FormField>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Priority" htmlFor="edit-task-priority" error={errors.priority?.message} required>
                <Select id="edit-task-priority" disabled={mutation.isPending} {...register("priority")}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </Select>
              </FormField>
              <FormField
                label="Deadline"
                htmlFor="edit-task-deadline"
                error={errors.deadline?.message}
                hint="A reason is required only when the deadline changes."
                required
              >
                <Input
                  id="edit-task-deadline"
                  type="datetime-local"
                  min={toDateTimeLocalValue(new Date(Date.now() + 5 * 60_000))}
                  disabled={mutation.isPending}
                  aria-invalid={errors.deadline ? true : undefined}
                  {...register("deadline")}
                />
              </FormField>
            </div>
            <FormField
              label="Deadline change reason"
              htmlFor="edit-task-reason"
              error={errors.reason?.message}
              hint="Required when the deadline changes; recorded in task history."
            >
              <Textarea
                id="edit-task-reason"
                rows={2}
                placeholder="Why is the deadline changing?"
                disabled={mutation.isPending}
                {...register("reason")}
              />
            </FormField>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Client reference" htmlFor="edit-task-client" error={errors.clientReference?.message}>
                <Input id="edit-task-client" disabled={mutation.isPending} {...register("clientReference")} />
              </FormField>
              <FormField
                label="Shipment reference"
                htmlFor="edit-task-shipment"
                error={errors.shipmentReference?.message}
              >
                <Input id="edit-task-shipment" disabled={mutation.isPending} {...register("shipmentReference")} />
              </FormField>
              <FormField label="Container number" htmlFor="edit-task-container" error={errors.containerNumber?.message}>
                <Input id="edit-task-container" disabled={mutation.isPending} {...register("containerNumber")} />
              </FormField>
              <FormField
                label="Warehouse reference"
                htmlFor="edit-task-warehouse"
                error={errors.warehouseReference?.message}
              >
                <Input id="edit-task-warehouse" disabled={mutation.isPending} {...register("warehouseReference")} />
              </FormField>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={mutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={mutation.isPending}>
              Save Changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
