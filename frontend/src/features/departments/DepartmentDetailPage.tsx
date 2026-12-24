import { Link, useParams } from "react-router";
import { ArrowLeft, BarChart3, Pencil } from "lucide-react";
import { ErrorState, PageContainer, PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { DepartmentInfoCard } from "@/features/departments/components/DepartmentInfoCard";
import { DepartmentMembersCard } from "@/features/departments/components/DepartmentMembersCard";
import { DepartmentMembershipCard } from "@/features/departments/components/DepartmentMembershipCard";
import {
  useDepartmentDetailQuery,
} from "@/features/departments/queries";
import {
  useEmployeeDetailQuery,
  useEmployeesListQuery,
} from "@/features/employees/queries";
import { usePageTitle } from "@/hooks";
import { PERMISSIONS } from "@/lib/permissions";
import { errorMessage } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

export function DepartmentDetailPage() {
  const { id = "" } = useParams();
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const currentUser = useAuthStore((state) => state.user);
  const canManage = hasPermission(PERMISSIONS.DEPARTMENTS_MANAGE);
  const canViewEmployees =
    hasPermission(PERMISSIONS.EMPLOYEES_VIEW_ALL) ||
    hasPermission(PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT);

  const departmentQuery = useDepartmentDetailQuery(id, { enabled: Boolean(id) });

  const department = departmentQuery.data;
  usePageTitle(department?.name ?? "Department Details");
  const canViewDepartmentAnalytics = Boolean(
    department &&
      (hasPermission(PERMISSIONS.PERFORMANCE_VIEW_ALL) ||
        (hasPermission(PERMISSIONS.PERFORMANCE_VIEW_TEAM) &&
          currentUser?.departmentId != null &&
          currentUser.departmentId === department.id)),
  );

  const membersQuery = useEmployeesListQuery(
    { departmentId: id, page: 1, limit: 5 },
    {
      enabled: Boolean(id) && canViewEmployees,
      queryKeyParams: { departmentId: id, page: 1, limit: 5, scope: "department-detail" },
    },
  );

  const managerQuery = useEmployeeDetailQuery(department?.managerId ?? "", {
    enabled: Boolean(department?.managerId) && canViewEmployees,
  });

  if (departmentQuery.isError) {
    return (
      <PageContainer>
        <PageHeader
          title="Department Details"
          breadcrumbs={[{ label: "Departments", to: "/departments" }, { label: "Not found" }]}
        />
        <ErrorState
          title="Unable to load this department"
          message={errorMessage(departmentQuery.error, "The department could not be found or you do not have access.")}
          onRetry={() => void departmentQuery.refetch()}
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={department?.name ?? "Department Details"}
        description={department ? `Department code ${department.code}` : "Department information"}
        breadcrumbs={[
          { label: "Departments", to: "/departments" },
          { label: department?.name ?? "Details" },
        ]}
        actions={
          <>
            <Button asChild variant="secondary">
              <Link to="/departments">
                <ArrowLeft aria-hidden="true" />
                Back
              </Link>
            </Button>
            {canViewDepartmentAnalytics ? (
              <Button asChild variant="secondary">
                <Link to={`/analytics/departments/${id}`}>
                  <BarChart3 aria-hidden="true" />
                  Department Analytics
                </Link>
              </Button>
            ) : null}
            {department && canManage ? (
              <Button asChild>
                <Link to={`/departments/${id}/edit`}>
                  <Pencil aria-hidden="true" />
                  Edit Department
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      {departmentQuery.isLoading || !department ? (
        <div className="h-56 animate-pulse rounded-md border border-border bg-card" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <DepartmentInfoCard
            department={department}
            manager={managerQuery.data}
            managerError={managerQuery.error}
          />

          <DepartmentMembershipCard
            departmentId={department.id}
            canViewEmployees={canViewEmployees}
            isLoading={membersQuery.isLoading}
            isError={membersQuery.isError}
            total={membersQuery.data?.pagination.total ?? 0}
          />

          {canViewEmployees ? (
            <DepartmentMembersCard
              members={membersQuery.data?.items ?? []}
              loading={membersQuery.isLoading}
              error={membersQuery.error}
              onRetry={() => void membersQuery.refetch()}
            />
          ) : null}
        </div>
      )}
    </PageContainer>
  );
}
