import { Link } from "react-router";
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  PanelLeftOpen,
  Settings,
  User,
} from "lucide-react";
import { GlobalSearchForm } from "@/app/layouts/components/GlobalSearchForm";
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
import { roleLabel } from "@/lib/utils";
import type { AuthUser } from "@/lib/api/types";

export function AppHeader({
  mobileOpen,
  sidebarCollapsed,
  searchText,
  onSearchChange,
  onSubmitSearch,
  onOpenMobile,
  onToggleCollapse,
  onLogout,
  canSeeNotifications,
  unreadCount,
  displayName,
  userInitials,
  user,
}: {
  mobileOpen: boolean;
  sidebarCollapsed: boolean;
  searchText: string;
  onSearchChange: (value: string) => void;
  onSubmitSearch: (event: React.FormEvent<HTMLFormElement>) => void;
  onOpenMobile: () => void;
  onToggleCollapse: () => void;
  onLogout: () => void;
  canSeeNotifications: boolean;
  unreadCount: number;
  displayName: string;
  userInitials: string;
  user: AuthUser | null;
}) {
  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 sm:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          type="button"
          aria-label="Open navigation menu"
          aria-expanded={mobileOpen}
          onClick={onOpenMobile}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded border border-border bg-card text-secondary-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
        >
          <Menu className="size-4" aria-hidden="true" />
        </button>

        {sidebarCollapsed ? (
          <button
            type="button"
            aria-label="Expand sidebar"
            title="Expand sidebar"
            onClick={onToggleCollapse}
            className="hidden size-9 shrink-0 items-center justify-center rounded border border-border bg-card text-secondary-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:inline-flex"
          >
            <PanelLeftOpen className="size-4" aria-hidden="true" />
          </button>
        ) : null}

        <GlobalSearchForm
          searchText={searchText}
          onSearchChange={onSearchChange}
          onSubmit={onSubmitSearch}
        />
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
                onLogout();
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
  );
}
