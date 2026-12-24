import { useEffect } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { ArrowLeft, Save } from "lucide-react";
import { FormError } from "@/components/shared/form-error";
import { ErrorState, PageContainer, PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { DepartmentFormFields } from "@/features/departments/components/DepartmentFormFields";
import {
  departmentSchema,
  type DepartmentFormValues,
} from "@/features/departments/department-form-schema";
import {
  useCreateDepartmentMutation,
  useDepartmentDetailQuery,
  useUpdateDepartmentMutation,
} from "@/features/departments/queries";
import { useEmployeesListQuery } from "@/features/employees/queries";
import { usePageTitle } from "@/hooks";
import { PERMISSIONS } from "@/lib/permissions";
import { errorMessage } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

export function DepartmentFormPage({ mode }: { mode: "create" | "edit" }) {
  usePageTitle(mode === "create" ? "Create Department" : "Edit Department");
  const navigate = useNavigate();
  const { id = "" } = useParams();
  const canManage = useAuthStore((state) => state.hasPermission)(PERMISSIONS.DEPARTMENTS_MANAGE);

  const departmentQuery = useDepartmentDetailQuery(id, {
    enabled: mode === "edit" && Boolean(id),
  });

  const managersQuery = useEmployeesListQuery(
    { departmentId: id, role: "supervisor", isActive: true, page: 1, limit: 100 },
    {
      enabled: mode === "edit" && Boolean(id) && canManage,
      queryKeyParams: {
        departmentId: id,
        role: "supervisor",
        isActive: true,
        scope: "manager-options",
        limit: 100,
      },
    },
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<DepartmentFormValues>({
    resolver: zodResolver(departmentSchema),
    defaultValues: {
      name: "",
      code: "",
      description: "",
      managerId: "",
      isActive: true,
    },
  });

  useEffect(() => {
    const department = departmentQuery.data;
    if (mode === "edit" && department) {
      reset({
        name: department.name,
        code: department.code,
        description: department.description ?? "",
        managerId: department.managerId ?? "",
        isActive: department.isActive,
      });
    }
  }, [departmentQuery.data, mode, reset]);

  const createMutation = useCreateDepartmentMutation({
    onCreated: (saved) => {
      navigate(`/departments/${saved.id}`, { replace: true });
    },
  });

  const updateMutation = useUpdateDepartmentMutation(
    id,
    departmentQuery.data ? departmentQuery.data.managerId : undefined,
    {
      onUpdated: (saved) => {
        navigate(`/departments/${saved.id}`, { replace: true });
      },
    },
  );

  const mutationError =
    mode === "create" ? createMutation.error : updateMutation.error;
  const mutationPending =
    mode === "create" ? createMutation.isPending : updateMutation.isPending;

  const onSubmit = handleSubmit((values) => {
    if (mode === "create") createMutation.mutate(values);
    else updateMutation.mutate(values);
  });

  if (!canManage) return <Navigate to="/403" replace />;

  if (mode === "edit" && departmentQuery.isError) {
    return (
      <PageContainer>
        <PageHeader
          title="Edit Department"
          breadcrumbs={[
            { label: "Departments", to: "/departments" },
            { label: "Department", to: `/departments/${id}` },
            { label: "Edit" },
          ]}
        />
        <ErrorState
          title="Unable to load this department"
          message={errorMessage(departmentQuery.error)}
          onRetry={() => void departmentQuery.refetch()}
        />
      </PageContainer>
    );
  }

  const managers = managersQuery.data?.items ?? [];
  const existingManagerId = departmentQuery.data?.managerId ?? null;
  const managerOptionsMissingExisting = Boolean(
    mode === "edit" &&
      existingManagerId &&
      !managers.some((manager) => manager.id === existingManagerId),
  );
  const loading = mode === "edit" && departmentQuery.isLoading;

  return (
    <PageContainer>
      <PageHeader
        title={mode === "create" ? "Create Department" : "Edit Department"}
        description={
          mode === "create"
            ? "Add an organizational department to the directory."
            : "Update department information and its designated manager."
        }
        breadcrumbs={[
          { label: "Departments", to: "/departments" },
          ...(mode === "edit" && departmentQuery.data
            ? [{ label: departmentQuery.data.name, to: `/departments/${id}` }]
            : []),
          { label: mode === "create" ? "Create Department" : "Edit Department" },
        ]}
        actions={
          <Button asChild variant="secondary">
            <Link to={mode === "edit" ? `/departments/${id}` : "/departments"}>
              <ArrowLeft aria-hidden="true" />
              Cancel
            </Link>
          </Button>
        }
      />

      {loading ? (
        <div className="h-80 animate-pulse rounded-md border border-border bg-card" />
      ) : (
        <form
          onSubmit={onSubmit}
          noValidate
          className="flex flex-col gap-6"
          aria-label="Department form"
        >
          <FormError message={mutationError ? errorMessage(mutationError) : null} />
          <DepartmentFormFields
            mode={mode}
            register={register}
            errors={errors}
            managers={managers}
            existingManagerId={existingManagerId}
            managerOptionsMissingExisting={managerOptionsMissingExisting}
          />
          <div className="flex flex-wrap justify-end gap-3">
            <Button asChild variant="secondary">
              <Link to={mode === "edit" ? `/departments/${id}` : "/departments"}>Cancel</Link>
            </Button>
            <Button type="submit" loading={mutationPending}>
              <Save aria-hidden="true" />
              {mode === "create" ? "Save Department" : "Save Changes"}
            </Button>
          </div>
        </form>
      )}
    </PageContainer>
  );
}
