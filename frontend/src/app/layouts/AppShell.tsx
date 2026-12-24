import { Suspense, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Building2,
  CheckSquare,
  ChevronDown,
  FileText,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Shield,
  User,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BrandMark } from "@/app/layouts/AuthLayout";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Avatar } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLogoutMutation } from "@/features/auth/queries";
import { useUnreadNotifications } from "@/features/notifications/api";
import { listTasks } from "@/features/tasks/api";
import { queryKeys } from "@/lib/api/keys";
import {
  PERMISSIONS,
  authorizationScopeLabel,
  canViewAnalytics,
  canViewRequests,
  canViewTasks,
  canViewDailyReports,
} from "@/lib/permissions";
import { cn, fullName, initials, roleLabel } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import { useUIStore } from "@/stores/ui-store";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  visible: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

function useNavGroups(): NavGroup[] {
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const canSeeTasks = canViewTasks({ permissions: useAuthStore((state) => state.permissions) });
  const canSeeReports = canViewDailyReports({
    permissions: useAuthStore((state) => state.permissions),
  });
  const canSeeRequests = canViewRequests({ permissions: useAuthStore((state) => state.permissions) });
  const canSeeAnalytics = canViewAnalytics({
    permissions: useAuthStore((state) => state.permissions),
  });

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

function SidebarContent({
  collapsed,
  onNavigate,
  onToggleCollapse,
  onClose,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
  onToggleCollapse?: () => void;
  onClose?: () => void;
}) {
  const groups = useNavGroups();
  const permissions = useAuthStore((state) => state.permissions);
  const scopeLabel = authorizationScopeLabel({ permissions });
  const user = useAuthStore((state) => state.user);
  const unread = useUnreadNotifications(permissions.includes(PERMISSIONS.NOTIFICATIONS_MANAGE_OWN));
  const unreadCount = unread.data?.unreadCount ?? 0;
  const canSeeTasks = canViewTasks({ permissions });
  const tasksCountQuery = useQuery({
    queryKey: queryKeys.tasks.list({ page: 1, limit: 1, scope: "sidebar-count" }),
    queryFn: () => listTasks({ page: 1, limit: 1 }),
    enabled: canSeeTasks,
    staleTime: 60_000,
  });
  const taskCount = tasksCountQuery.data?.pagination.total ?? 0;

  return (
    <>
      <div
        className={cn(
          "flex h-16 shrink-0 items-center border-b border-border",
          collapsed ? "justify-center px-2" : "justify-between px-4",
        )}
      >
        {collapsed ? (
          <Link
            to="/"
            className="flex size-8 items-center justify-center rounded bg-primary text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Enterprise Ops home"
            onClick={onNavigate}
          >
            <Layers className="size-4" aria-hidden="true" />
          </Link>
        ) : (
          <div onClick={onNavigate}>
            <BrandMark variant="sidebar" />
          </div>
        )}
        {!collapsed && onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex size-8 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : null}
        {!collapsed && onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden size-8 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:inline-flex"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <PanelLeftClose className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <nav
        aria-label="Primary navigation"
        className="flex flex-1 flex-col gap-6 overflow-y-auto p-3 scrollbar-thin"
      >
        {groups.map((group) => (
          <div key={group.label} className="flex flex-col gap-1">
            {!collapsed ? (
              <span className="px-3 py-1 font-label text-label-sm text-muted-foreground">
                {group.label}
              </span>
            ) : (
              <span className="sr-only">{group.label}</span>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const showTaskBadge =
                item.to === "/tasks" && taskCount > 0 && !collapsed;
              const showNotificationBadge =
                item.to === "/notifications" && unreadCount > 0 && !collapsed;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-3 rounded px-3 py-2 font-label text-label-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      collapsed && "justify-center px-0",
                      isActive
                        ? "bg-primary-tint text-primary"
                        : "text-secondary-foreground hover:bg-surface-hover hover:text-foreground",
                    )
                  }
                >
                  <Icon className="size-5 shrink-0" aria-hidden="true" />
                  <span className={cn("truncate", collapsed && "sr-only")}>
                    {item.label}
                  </span>
                  {showTaskBadge ? (
                    <span className="ml-auto inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1 font-label text-label-sm text-primary-foreground tabular-nums">
                      {taskCount > 99 ? "99+" : taskCount}
                    </span>
                  ) : null}
                  {showNotificationBadge ? (
                    <span className="ml-auto inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1 font-label text-label-sm text-primary-foreground tabular-nums">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  ) : null}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      <div
        className={cn(
          "shrink-0 border-t border-border p-4",
          collapsed && "flex justify-center p-2",
        )}
      >
        {collapsed ? (
          <Avatar
            initials={initials(user?.firstName, user?.lastName)}
            size="sm"
            className="border border-primary-tint"
          />
        ) : (
          <div className="flex flex-col gap-2">
            <span className="font-label text-label-sm text-muted-foreground">
              Active authorization
            </span>
            <div className="flex flex-wrap items-center gap-1">
              <span className="inline-flex items-center gap-1 rounded-sm bg-primary-tint px-2 py-1 font-label text-label-sm text-primary">
                <Shield className="size-3.5" aria-hidden="true" />
                {roleLabel(user?.role)}
              </span>
              <span className="inline-flex items-center rounded-sm bg-surface-secondary px-2 py-1 font-label text-label-sm text-secondary-foreground">
                {scopeLabel}
              </span>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

export function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const logoutMutation = useLogoutMutation();
  const sidebarCollapsed = useUIStore((state) => state.sidebarCollapsed);
  const toggleSidebarCollapsed = useUIStore((state) => state.toggleSidebarCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const permissions = useAuthStore((state) => state.permissions);
  const canSeeNotifications = permissions.includes(PERMISSIONS.NOTIFICATIONS_MANAGE_OWN);
  const unread = useUnreadNotifications(canSeeNotifications);
  const unreadCount = unread.data?.unreadCount ?? 0;

  const initialQuery = new URLSearchParams(location.search).get("q") ?? "";
  const [searchText, setSearchText] = useState(initialQuery);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname === "/search") {
      setSearchText(new URLSearchParams(location.search).get("q") ?? "");
    }
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const displayName = fullName(user, "Account");
  const userInitials = initials(user?.firstName, user?.lastName);

  const handleLogout = () => {
    logoutMutation.mutate(undefined, {
      onSettled: () => {
        queryClient.clear();
        toast.success("Signed out");
        navigate("/login", { replace: true });
      },
    });
  };

  const submitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = searchText.trim();
    if (!query) {
      navigate("/search");
      return;
    }
    navigate(`/search?q=${encodeURIComponent(query)}`);
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-sm focus:bg-primary focus:px-3 focus:py-2 focus:font-label focus:text-label-md focus:text-primary-foreground"
      >
        Skip to main content
      </a>

      {mobileOpen ? (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          aria-label="Close navigation menu"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        aria-label="Sidebar"
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex min-h-screen shrink-0 flex-col border-r border-border bg-card transition-[width,transform] duration-200 lg:static lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
          sidebarCollapsed && !mobileOpen ? "w-[68px]" : "w-64",
        )}
      >
        <SidebarContent
          collapsed={sidebarCollapsed && !mobileOpen}
          onNavigate={mobileOpen ? () => setMobileOpen(false) : undefined}
          onToggleCollapse={toggleSidebarCollapsed}
          onClose={mobileOpen ? () => setMobileOpen(false) : undefined}
        />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(true)}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded border border-border bg-card text-secondary-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
            >
              <Menu className="size-4" aria-hidden="true" />
            </button>

            {sidebarCollapsed ? (
              <button
                type="button"
                aria-label="Expand sidebar"
                title="Expand sidebar"
                onClick={toggleSidebarCollapsed}
                className="hidden size-9 shrink-0 items-center justify-center rounded border border-border bg-card text-secondary-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:inline-flex"
              >
                <PanelLeftOpen className="size-4" aria-hidden="true" />
              </button>
            ) : null}

            <form role="search" onSubmit={submitSearch} className="relative w-full max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <label htmlFor="global-search" className="sr-only">
                Global search
              </label>
              <input
                id="global-search"
                type="search"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search employees, tasks, departments..."
                className="h-9 w-full rounded border border-border bg-surface-secondary py-2 pl-9 pr-3 font-body text-body-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/25"
              />
            </form>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <ThemeToggle />
            {canSeeNotifications ? (
              <Link
                to="/notifications"
                aria-label={
                  unreadCount > 0
                    ? `Notifications, ${unreadCount} unread`
                    : "Notifications"
                }
                title="Notifications"
                className="relative inline-flex size-9 items-center justify-center rounded border border-border bg-card text-secondary-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Bell className="size-4" aria-hidden="true" />
                {unreadCount > 0 ? (
                  <span
                    className="absolute right-1.5 top-1.5 size-2 rounded-full bg-primary"
                    aria-hidden="true"
                  />
                ) : null}
              </Link>
            ) : null}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-2 rounded border border-transparent px-1 py-1 text-left transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Open user menu"
                >
                  <Avatar initials={userInitials} />
                  <span className="hidden min-w-0 flex-col leading-tight sm:flex">
                    <span className="max-w-36 truncate font-label text-label-md text-foreground">
                      {displayName}
                    </span>
                    <span className="max-w-36 truncate font-body text-label-sm text-muted-foreground">
                      {roleLabel(user?.role)}
                    </span>
                  </span>
                  <ChevronDown
                    className="hidden size-4 shrink-0 text-muted-foreground sm:block"
                    aria-hidden="true"
                  />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <span className="block truncate text-foreground">{displayName}</span>
                  <span className="block truncate font-normal">{user?.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/profile">
                    <User aria-hidden="true" />
                    My Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/settings/account">
                    <Settings aria-hidden="true" />
                    Account Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={(event) => {
                    event.preventDefault();
                    handleLogout();
                  }}
                  className="text-danger focus:text-danger"
                >
                  <LogOut aria-hidden="true" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <div id="main-content" tabIndex={-1} className="flex flex-1 flex-col focus:outline-none">
          <Suspense
            fallback={
              <div
                className="flex min-h-[40vh] flex-1 flex-col items-center justify-center gap-3 p-8"
                role="status"
                aria-live="polite"
              >
                <span
                  className="size-8 animate-spin rounded-full border-2 border-border border-t-primary"
                  aria-hidden="true"
                />
                <span className="font-body text-body-sm text-muted-foreground">
                  Loading page…
                </span>
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
