import { NavLink } from "react-router";
import { PERMISSIONS, canReviewDailyReports } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

interface ReportsNavItem {
  to: string;
  label: string;
  visible: boolean;
}

export function ReportsNav() {
  const permissions = useAuthStore((state) => state.permissions);
  const canSubmit = permissions.includes(PERMISSIONS.DAILY_REPORTS_SUBMIT);
  const canReview = canReviewDailyReports({ permissions });

  const items: ReportsNavItem[] = [
    { to: "/reports/all", label: "All Activity Reports", visible: true },
    { to: "/reports/pending", label: "Pending Reviews", visible: canReview },
    { to: "/reports/my", label: "My Reports", visible: canSubmit },
  ].filter((item) => item.visible);

  return (
    <nav
      aria-label="Reports sections"
      className="flex flex-wrap items-center gap-1 rounded-md border border-border bg-card p-1 shadow-sm"
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) =>
            cn(
              "inline-flex items-center rounded-sm px-3 py-1.5 font-label text-label-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isActive
                ? "bg-primary-tint text-primary"
                : "text-secondary-foreground hover:bg-surface-hover hover:text-foreground",
            )
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}
