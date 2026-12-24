import { Link, Navigate, useNavigate } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm } from "react-hook-form";
import { ArrowLeft, Plus, Save, Trash2 } from "lucide-react";
import { FormError } from "@/components/shared/form-error";
import { FormField } from "@/components/shared/form-field";
import { PageContainer, PageHeader } from "@/components/shared/page";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import {
  PRIORITY_OPTIONS,
  RESPONSIBILITY_OPTIONS,
  createTaskSchema,
  type CreateTaskFormValues,
} from "@/features/tasks/helpers";
import { useAssignableEmployees, useCreateTaskMutation } from "@/features/tasks/queries";
import { usePageTitle } from "@/hooks";
import { canCreateTask } from "@/lib/permissions";
import { errorMessage, fullName, toDateTimeLocalValue } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

type FormValues = CreateTaskFormValues;

export function CreateTaskPage() {
  usePageTitle("Create Task");
  const navigate = useNavigate();
  const permissions = useAuthStore((state) => state.permissions);
  const canCreate = canCreateTask({ permissions });
  const employeesQuery = useAssignableEmployees(canCreate);

  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(createTaskSchema),
    defaultValues: {
      title: "",
      description: "",
      priority: "medium",
      responsibilityMode: "shared",
      deadline: "",
      clientReference: "",
      shipmentReference: "",
      containerNumber: "",
      warehouseReference: "",
      assignments: [
        {
          employeeId: "",
          responsibilityTitle: "",
          responsibilityDescription: "",
          assignmentType: "",
        },
      ],
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: "assignments" });
  const responsibilityMode = watch("responsibilityMode");
  const assignments = watch("assignments");
  const minDeadline = toDateTimeLocalValue(new Date(Date.now() + 5 * 60_000));

  const mutation = useCreateTaskMutation({
    onSuccess: (task) => navigate(`/tasks/${task.id}`, { replace: true }),
  });

  const onSubmit = handleSubmit((values) => mutation.mutate(values));

  if (!canCreate) {
    return <Navigate to="/403" replace />;
  }

  const employeeOptions = employeesQuery.data?.items ?? [];
  const employeesTruncated = (employeesQuery.data?.pagination.total ?? 0) > employeeOptions.length;

  return (
    <PageContainer>
      <PageHeader
        title="Create Task"
        description="Define the task, deadline and one or more staff assignments."
        breadcrumbs={[{ label: "Tasks", to: "/tasks" }, { label: "Create Task" }]}
        actions={
          <Button asChild variant="secondary">
            <Link to="/tasks">
              <ArrowLeft aria-hidden="true" />
              Cancel
            </Link>
          </Button>
        }
      />

      {employeesQuery.isError ? (
        <Alert variant="danger" title="Unable to load employees">
          {errorMessage(employeesQuery.error, "The assignable employee directory could not be loaded.")}
        </Alert>
      ) : null}

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6" aria-label="Create task form">
        <FormError message={mutation.error ? errorMessage(mutation.error) : null} />

        <Card>
          <CardContent className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 sm:p-6">
            <div className="sm:col-span-2">
              <h2 className="font-headline text-headline-md text-foreground">Task Details</h2>
              <p className="font-body text-body-sm text-muted-foreground">
                Title, description, priority and the deadline employees are measured against.
              </p>
            </div>
            <FormField label="Task title" htmlFor="task-title" error={errors.title?.message} required className="sm:col-span-2">
              <Input
                id="task-title"
                placeholder="e.g. Q1 Production Access Audit"
                aria-invalid={errors.title ? true : undefined}
                {...register("title")}
              />
            </FormField>
            <FormField label="Description" htmlFor="task-description" error={errors.description?.message} required className="sm:col-span-2">
              <Textarea
                id="task-description"
                rows={4}
                placeholder="Describe the objective, scope and expected deliverables…"
                aria-invalid={errors.description ? true : undefined}
                {...register("description")}
              />
            </FormField>
            <FormField label="Priority" htmlFor="task-priority" error={errors.priority?.message} required>
              <Select id="task-priority" {...register("priority")}>
                {PRIORITY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField
              label="Deadline"
              htmlFor="task-deadline"
              error={errors.deadline?.message}
              hint="Must be in the future. Times use your browser's local time zone."
              required
            >
              <Input
                id="task-deadline"
                type="datetime-local"
                min={minDeadline}
                aria-invalid={errors.deadline ? true : undefined}
                {...register("deadline")}
              />
            </FormField>
            <FormField
              label="Responsibility mode"
              htmlFor="task-responsibility-mode"
              error={errors.responsibilityMode?.message}
              hint="Controls whether assignees share one responsibility or each has a distinct one."
              required
              className="sm:col-span-2"
            >
              <Select id="task-responsibility-mode" {...register("responsibilityMode")}>
                {RESPONSIBILITY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 sm:p-6">
            <div className="sm:col-span-2">
              <h2 className="font-headline text-headline-md text-foreground">References</h2>
              <p className="font-body text-body-sm text-muted-foreground">
                Optional operational references that help employees identify the work.
              </p>
            </div>
            <FormField label="Client reference" htmlFor="task-client-reference" error={errors.clientReference?.message}>
              <Input id="task-client-reference" placeholder="Optional" {...register("clientReference")} />
            </FormField>
            <FormField label="Shipment reference" htmlFor="task-shipment-reference" error={errors.shipmentReference?.message}>
              <Input id="task-shipment-reference" placeholder="Optional" {...register("shipmentReference")} />
            </FormField>
            <FormField label="Container number" htmlFor="task-container-number" error={errors.containerNumber?.message}>
              <Input id="task-container-number" placeholder="Optional" {...register("containerNumber")} />
            </FormField>
            <FormField label="Warehouse reference" htmlFor="task-warehouse-reference" error={errors.warehouseReference?.message}>
              <Input id="task-warehouse-reference" placeholder="Optional" {...register("warehouseReference")} />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-5 p-5 sm:p-6">
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-headline-md text-foreground">Assignments</h2>
              <p className="font-body text-body-sm text-muted-foreground">
                Choose active staff from your employee directory and describe their responsibility.
              </p>
            </div>

            {employeesTruncated ? (
              <Alert variant="info">
                Showing the first {employeeOptions.length} active staff from your directory. Narrow the
                employee directory if the person you need is not listed.
              </Alert>
            ) : null}

            <div className="flex flex-col gap-4">
              {fields.map((field, index) => {
                const fieldErrors = errors.assignments?.[index];
                const selectedEmployeeId = assignments?.[index]?.employeeId;
                return (
                  <fieldset
                    key={field.id}
                    className="flex flex-col gap-3 rounded-md border border-border bg-surface-secondary/30 p-4"
                  >
                    <legend className="px-1 font-label text-label-md text-foreground">
                      Assignment {index + 1}
                    </legend>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <FormField
                        label="Employee"
                        htmlFor={`assignment-employee-${index}`}
                        error={fieldErrors?.employeeId?.message}
                        required
                      >
                        <Select
                          id={`assignment-employee-${index}`}
                          disabled={employeesQuery.isLoading}
                          aria-invalid={fieldErrors?.employeeId ? true : undefined}
                          {...register(`assignments.${index}.employeeId`)}
                        >
                          <option value="">Select an active staff member</option>
                          {employeeOptions.map((employee) => (
                            <option key={employee.id} value={employee.id}>
                              {fullName(employee)} · {employee.email}
                            </option>
                          ))}
                          {selectedEmployeeId &&
                          !employeeOptions.some((employee) => employee.id === selectedEmployeeId) ? (
                            <option value={selectedEmployeeId}>Currently selected employee</option>
                          ) : null}
                        </Select>
                      </FormField>
                      {responsibilityMode === "mixed" ? (
                        <FormField
                          label="Assignment type"
                          htmlFor={`assignment-type-${index}`}
                          error={fieldErrors?.assignmentType?.message}
                          required
                        >
                          <Select
                            id={`assignment-type-${index}`}
                            aria-invalid={fieldErrors?.assignmentType ? true : undefined}
                            {...register(`assignments.${index}.assignmentType`)}
                          >
                            <option value="">Select type</option>
                            <option value="shared">Shared</option>
                            <option value="individual">Individual</option>
                          </Select>
                        </FormField>
                      ) : (
                        <div className="flex flex-col justify-end gap-1.5 pb-2">
                          <span className="font-label text-label-sm text-muted-foreground">Assignment type</span>
                          <span className="inline-flex w-fit items-center rounded-sm bg-primary-tint px-2 py-1 font-label text-label-sm text-primary">
                            {responsibilityMode === "shared" ? "Shared" : "Individual"}
                          </span>
                        </div>
                      )}
                      <FormField
                        label="Responsibility title"
                        htmlFor={`assignment-title-${index}`}
                        error={fieldErrors?.responsibilityTitle?.message}
                        hint="Optional short label for this employee's part of the work."
                      >
                        <Input
                          id={`assignment-title-${index}`}
                          placeholder="e.g. Review access logs"
                          {...register(`assignments.${index}.responsibilityTitle`)}
                        />
                      </FormField>
                      <FormField
                        label="Responsibility description"
                        htmlFor={`assignment-description-${index}`}
                        error={fieldErrors?.responsibilityDescription?.message}
                      >
                        <Textarea
                          id={`assignment-description-${index}`}
                          rows={3}
                          placeholder="Describe what this employee is responsible for…"
                          {...register(`assignments.${index}.responsibilityDescription`)}
                        />
                      </FormField>
                    </div>
                    {fields.length > 1 ? (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          variant="danger-outline"
                          size="sm"
                          onClick={() => remove(index)}
                        >
                          <Trash2 aria-hidden="true" />
                          Remove assignment
                        </Button>
                      </div>
                    ) : null}
                  </fieldset>
                );
              })}
            </div>

            {errors.assignments?.root?.message ? (
              <p className="font-body text-body-sm text-danger" role="alert">
                {errors.assignments.root.message}
              </p>
            ) : null}

            <div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  append({
                    employeeId: "",
                    responsibilityTitle: "",
                    responsibilityDescription: "",
                    assignmentType: "",
                  })
                }
                disabled={fields.length >= 100}
              >
                <Plus aria-hidden="true" />
                Add Assignment
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-wrap justify-end gap-3">
          <Button asChild variant="secondary">
            <Link to="/tasks">Cancel</Link>
          </Button>
          <Button type="submit" loading={mutation.isPending} disabled={employeesQuery.isError}>
            <Save aria-hidden="true" />
            Create Task
          </Button>
        </div>
      </form>
    </PageContainer>
  );
}
