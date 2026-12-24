import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Building2,
  CheckSquare,
  FileText,
  LayoutDashboard,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  PERMISSIONS,
  canViewAnalytics,
  canViewDailyReports,
  canViewRequests,
  canViewTasks,
} from "@/lib/permissions";
import { useAuthStore } from "@/stores/auth-store";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  visible: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export function useNavGroups(): NavGroup[] {
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const permissions = useAuthStore((state) => state.permissions);
  const canSeeTasks = canViewTasks({ permissions });
  const canSeeReports = canViewDailyReports({ permissions });
  const canSeeRequests = canViewRequests({ permissions });
  const canSeeAnalytics = canViewAnalytics({ permissions });

  const groups: NavGroup[] = [
    {
      label: "Core",
      items: [
        { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true, visible: true },
        { to: "/tasks", label: "Tasks", icon: CheckSquare, visible: canSeeTasks },
        { to: "/reports", label: "Activity Reports", icon: FileText, visible: canSeeReports },
        {
          to: "/requests",
          label: "Reassignment Requests",
          icon: ArrowLeftRight,
          visible: canSeeRequests,
        },
      ],
    },
    {
      label: "Organization",
      items: [
        {
          to: "/employees",
          label: "Employees",
          icon: Users,
          visible:
            hasPermission(PERMISSIONS.EMPLOYEES_VIEW_ALL) ||
            hasPermission(PERMISSIONS.EMPLOYEES_VIEW_DEPARTMENT),
        },
        {
          to: "/departments",
          label: "Departments",
          icon: Building2,
          visible:
            hasPermission(PERMISSIONS.DEPARTMENTS_VIEW_ALL) ||
            hasPermission(PERMISSIONS.DEPARTMENTS_VIEW_DEPARTMENT),
        },
        { to: "/analytics", label: "Analytics", icon: BarChart3, visible: canSeeAnalytics },
      ],
    },
    {
      label: "System",
      items: [
        {
          to: "/notifications",
          label: "Notifications",
          icon: Bell,
          visible: hasPermission(PERMISSIONS.NOTIFICATIONS_MANAGE_OWN),
        },
        {
          to: "/settings/account",
          label: "Account Settings",
          icon: Settings,
          visible: true,
        },
      ],
    },
  ];

  return groups
    .map((group) => ({ ...group, items: group.items.filter((item) => item.visible) }))
    .filter((group) => group.items.length > 0);
}
