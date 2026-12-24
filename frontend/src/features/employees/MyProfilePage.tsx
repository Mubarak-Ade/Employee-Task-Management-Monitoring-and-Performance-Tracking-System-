import { Link } from "react-router";
import {
  BarChart3,
  Building2,
  CalendarDays,
  Lock,
  Pencil,
  Settings2,
  Shield,
  User,
} from "lucide-react";
import { ErrorState, PageContainer, PageHeader } from "@/components/shared/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, Card } from "@/components/ui/card";
import { ProfileField } from "@/features/employees/components/ProfileField";
import { ProfileLoadingSkeleton } from "@/features/employees/components/ProfileLoadingSkeleton";
import { ProfileSection } from "@/features/employees/components/ProfileSection";
import { useDepartmentListQuery } from "@/features/departments/queries";
import { useEmployeeDetailQuery } from "@/features/employees/queries";
import { usePageTitle } from "@/hooks";
import { PERMISSIONS, canManageEmployee, canViewPerformance } from "@/lib/permissions";
import { errorMessage, formatDate, formatDateTime, fullName, initials, roleLabel } from "@/lib/utils";
import { useAuthStore, usePermissionHolder } from "@/stores/auth-store";

export function MyProfilePage() {
  usePageTitle("My Profile");
  const currentUser = useAuthStore((state) => state.user);
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const canViewDepartments =
    hasPermission(PERMISSIONS.DEPARTMENTS_VIEW_ALL) ||
    hasPermission(PERMISSIONS.DEPARTMENTS_VIEW_DEPARTMENT);

  const employeeQuery = useEmployeeDetailQuery(currentUser?.id ?? "", {
    enabled: Boolean(currentUser?.id),
  });

  const departmentsQuery = useDepartmentListQuery(
    { page: 1, limit: 100 },
    {
      enabled: canViewDepartments,
      staleTime: 60_000,
      queryKeyParams: { limit: 100, scope: "lookup" },
    },
  );

  const profile = employeeQuery.data;
  const holder = usePermissionHolder();
  const canEdit = Boolean(
    holder &&
      profile &&
      canManageEmployee(holder, {
        id: profile.id,
        departmentId: profile.departmentId,
        role: profile.role,
      }),
  );
  const departmentName = (() => {
    if (!profile) return "";
    if (!profile.departmentId) return "Unassigned";
    const resolved = departmentsQuery.data?.items.find(
      (dept) => dept.id === profile.departmentId,
    )?.name;
    if (resolved) return resolved;
    if (canViewDepartments && departmentsQuery.isLoading) return "Loading department…";
    return canViewDepartments ? "Assigned department" : "Assigned";
  })();
  const canViewPerformanceAnalytics = Boolean(
    holder &&
      profile &&
      canViewPerformance(holder, {
        id: profile.id,
        departmentId: profile.departmentId,
      }),
  );
  const policyLabel = canEdit
    ? "Admin-managed: profile fields editable"
    : "Read-only: admin-managed record";
  const policyDetail = canEdit
    ? "Use Edit Profile to update name, email, role, department, or account status."
    : "Contact your supervisor or system administrator to request changes to your profile.";

  return (
    <PageContainer>
      <PageHeader
        title="My Profile"
        description="View your personal employee record, role assignments, and employment details."
        actions={
          <>
            {canViewPerformanceAnalytics ? (
              <Button asChild variant="secondary">
                <Link to={`/analytics/employees/${profile!.id}`}>
                  <BarChart3 aria-hidden="true" />
                  Performance Analytics
                </Link>
              </Button>
            ) : null}
            <Button asChild variant="secondary">
              <Link to="/settings/account">
                <Settings2 aria-hidden="true" />
                Account Settings
              </Link>
            </Button>
            {canEdit ? (
              <Button asChild>
                <Link to={`/employees/${profile!.id}/edit`}>
                  <Pencil aria-hidden="true" />
                  Edit Profile
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      {employeeQuery.isError ? (
        <ErrorState
          title="Unable to load your profile"
          message={errorMessage(employeeQuery.error, "Your profile could not be loaded.")}
          onRetry={() => void employeeQuery.refetch()}
        />
      ) : employeeQuery.isLoading || !profile ? (
        <ProfileLoadingSkeleton />
      ) : (
        <>
          <Card
            className="flex flex-col gap-5 p-5 shadow-sm sm:p-6 md:flex-row md:items-center md:justify-between"
            role="region"
            aria-label="Profile identity"
          >
            <div className="flex min-w-0 flex-col gap-5 sm:flex-row sm:items-center">
              <Avatar
                initials={initials(profile.firstName, profile.lastName)}
                size="lg"
                className="size-16 border-2 border-border text-headline-md sm:size-20 sm:text-headline-lg"
              />
              <div className="flex min-w-0 flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-headline text-headline-md text-foreground">
                    {fullName(profile)}
                  </h2>
                  <Badge
                    variant="outline"
                    className={
                      profile.isActive
                        ? "border-success text-success"
                        : "text-secondary-foreground"
                    }
                  >
                    {profile.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <p className="font-body text-body-sm text-muted-foreground">
                  {roleLabel(profile.role)} · {departmentName}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="inline-flex items-center gap-1.5 rounded-sm bg-primary-tint px-2 py-1 font-label text-label-sm text-primary">
                    <Shield className="size-3.5" aria-hidden="true" />
                    {roleLabel(profile.role)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-sm bg-surface-secondary px-2 py-1 font-label text-label-sm text-secondary-foreground">
                    <Building2 className="size-3.5" aria-hidden="true" />
                    {departmentName}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-sm bg-surface-secondary px-2 py-1 font-label text-label-sm tabular-nums text-secondary-foreground">
                    <CalendarDays className="size-3.5" aria-hidden="true" />
                    Member since {formatDate(profile.createdAt)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex w-full flex-col items-start gap-1 rounded-sm border border-border bg-surface-secondary px-4 py-3 text-left md:w-auto md:max-w-xs md:items-end md:text-right">
              <span className="font-label text-label-sm text-secondary-foreground">
                Permission Policy
              </span>
              <span className="font-label text-label-md text-foreground">{policyLabel}</span>
              <span className="font-body text-body-sm text-muted-foreground">{policyDetail}</span>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ProfileSection
              title="Personal & Contact Information"
              meta={
                <>
                  <User className="size-3.5 text-primary" aria-hidden="true" />
                  <span className="text-primary">Contactable</span>
                </>
              }
            >
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <ProfileField label="Full Name" value={fullName(profile)} />
                <ProfileField
                  label="Account Status"
                  value={profile.isActive ? "Active" : "Inactive"}
                />
                <ProfileField label="Email Address" value={profile.email} fullWidth />
                <ProfileField
                  label="Last Updated"
                  value={formatDateTime(profile.updatedAt)}
                  fullWidth
                  tabular
                />
              </dl>
            </ProfileSection>

            <ProfileSection
              title="Organization & Employment"
              meta={
                <>
                  <Lock className="size-3.5" aria-hidden="true" />
                  <span>HR / Admin Managed</span>
                </>
              }
            >
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <ProfileField label="Department" value={departmentName} />
                <ProfileField label="Primary System Role" value={roleLabel(profile.role)} />
                <ProfileField
                  label="Account Status"
                  value={profile.isActive ? "Active" : "Inactive"}
                />
                <ProfileField
                  label="Member Since"
                  value={formatDate(profile.createdAt)}
                  tabular
                />
              </dl>
            </ProfileSection>
          </div>
        </>
      )}
    </PageContainer>
  );
}
