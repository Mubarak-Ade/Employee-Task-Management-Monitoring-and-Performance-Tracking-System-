import { NavLink, useLocation } from "react-router";
import { BarChart3, Building2, ClipboardList, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";

const ANALYTICS_LINKS = [
  { to: "/analytics", label: "Overview", icon: BarChart3, end: true },
  { to: "/analytics/employees", label: "Employee Analytics", icon: UsersRound, end: false },
  { to: "/analytics/tasks", label: "Task Analytics", icon: ClipboardList, end: false },
  {
    to: "/analytics/departments",
    label: "Department Analytics",
    icon: Building2,
    end: false,
  },
] as const;

export function AnalyticsNav() {
  const location = useLocation();

  return (
    <nav aria-label="Analytics sections">
      <div className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-sm bg-surface-secondary p-1">
        {ANALYTICS_LINKS.map((link) => {
          const Icon = link.icon;
          return (
            <NavLink
              key={link.to}
              to={`${link.to}${location.search}`}
              end={link.end}
              className={({ isActive }) =>
                cn(
                  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm px-3 py-1.5 font-label text-label-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isActive
                    ? "bg-card text-foreground shadow-sm"
                    : "text-secondary-foreground hover:text-foreground",
                )
              }
            >
              <Icon className="size-4" aria-hidden="true" />
              {link.label}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
