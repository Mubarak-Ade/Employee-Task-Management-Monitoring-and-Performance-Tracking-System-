import { Link, NavLink } from "react-router";
import {
  Layers,
  PanelLeftClose,
  Shield,
  X,
} from "lucide-react";
import { BrandMark } from "@/app/layouts/BrandMark";
import { useSidebarTaskCountQuery } from "@/app/layouts/queries";
import { useNavGroups } from "@/app/layouts/useNavGroups";
import { Avatar } from "@/components/ui/card";
import { useUnreadNotifications } from "@/features/notifications/queries";
import {
  PERMISSIONS,
  authorizationScopeLabel,
  canViewTasks,
} from "@/lib/permissions";
import { cn, initials, roleLabel } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

export function SidebarContent({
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
  const unread = useUnreadNotifications(
    permissions.includes(PERMISSIONS.NOTIFICATIONS_MANAGE_OWN),
  );
  const unreadCount = unread.data?.unreadCount ?? 0;
  const canSeeTasks = canViewTasks({ permissions });
  const tasksCountQuery = useSidebarTaskCountQuery(canSeeTasks);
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
