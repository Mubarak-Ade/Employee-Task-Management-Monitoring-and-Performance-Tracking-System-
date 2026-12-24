import { Suspense, useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AppHeader } from "@/app/layouts/components/AppHeader";
import { SidebarContent } from "@/app/layouts/components/SidebarContent";
import { useLogoutMutation } from "@/features/auth/queries";
import { useUnreadNotifications } from "@/features/notifications/queries";
import { PERMISSIONS } from "@/lib/permissions";
import { cn, fullName, initials } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import { useUIStore } from "@/stores/ui-store";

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
        <AppHeader
          mobileOpen={mobileOpen}
          sidebarCollapsed={sidebarCollapsed}
          searchText={searchText}
          onSearchChange={setSearchText}
          onSubmitSearch={submitSearch}
          onOpenMobile={() => setMobileOpen(true)}
          onToggleCollapse={toggleSidebarCollapsed}
          onLogout={handleLogout}
          canSeeNotifications={canSeeNotifications}
          unreadCount={unreadCount}
          displayName={displayName}
          userInitials={userInitials}
          user={user}
        />

        <div
          id="main-content"
          tabIndex={-1}
          className="flex flex-1 flex-col focus:outline-none"
        >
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
