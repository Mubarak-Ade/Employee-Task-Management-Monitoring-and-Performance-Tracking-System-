import { Link } from "react-router";
import { Check, Laptop, Moon, RotateCcw, ShieldCheck, Sun, UserRound } from "lucide-react";
import {
  PageContainer,
  PageHeader,
} from "@/components/shared/page";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Label, Select } from "@/components/ui/input";
import { usePageTitle } from "@/hooks";
import { cn, fullName, initials, roleLabel } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import {
  LANDING_PAGE_OPTIONS,
  applyThemeToDocument,
  useUIStore,
  type ThemePreference,
} from "@/stores/ui-store";

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  description: string;
  icon: typeof Sun;
}> = [
  {
    value: "light",
    label: "Light",
    description: "Always use the light appearance.",
    icon: Sun,
  },
  {
    value: "dark",
    label: "Dark",
    description: "Always use the dark appearance.",
    icon: Moon,
  },
  {
    value: "system",
    label: "System",
    description: "Follow your device's appearance setting.",
    icon: Laptop,
  },
];

export function AccountSettingsPage() {
  usePageTitle("Account Settings");
  const user = useAuthStore((state) => state.user);
  const theme = useUIStore((state) => state.theme);
  const compactTables = useUIStore((state) => state.compactTables);
  const relativeTimestamps = useUIStore((state) => state.relativeTimestamps);
  const defaultLandingPath = useUIStore((state) => state.defaultLandingPath);
  const setTheme = useUIStore((state) => state.setTheme);
  const setCompactTables = useUIStore((state) => state.setCompactTables);
  const setRelativeTimestamps = useUIStore((state) => state.setRelativeTimestamps);
  const setDefaultLandingPath = useUIStore((state) => state.setDefaultLandingPath);
  const resetPreferences = useUIStore((state) => state.resetPreferences);

  const landingOptions = LANDING_PAGE_OPTIONS as readonly {
    value: string;
    label: string;
  }[];
  const validLandingPath = landingOptions.some(
    (option) => option.value === defaultLandingPath,
  )
    ? defaultLandingPath
    : "/";

  const handleReset = () => {
    resetPreferences();
    applyThemeToDocument("system");
  };

  return (
    <PageContainer>
      <PageHeader
        title="Account Settings"
        description="Personalize how empts looks and behaves in this browser. Preferences are stored locally on this device."
      />

      <Alert variant="info" title="Browser-local preferences">
        These settings apply only to this browser and do not change your account
        record, role, or server permissions. Password and security settings are
        not available here.
      </Alert>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Appearance</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <p className="font-body text-body-sm text-muted-foreground">
                Choose how empts looks on this device. System follows your
                operating system preference and updates automatically.
              </p>
              <fieldset className="flex flex-col gap-3">
                <legend className="sr-only">Theme</legend>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {THEME_OPTIONS.map((option) => {
                    const Icon = option.icon;
                    const active = theme === option.value;
                    return (
                      <label
                        key={option.value}
                        className={cn(
                          "relative flex cursor-pointer flex-col gap-2 rounded-md border p-4 transition-colors focus-within:ring-2 focus-within:ring-ring",
                          active
                            ? "border-primary bg-primary-tint"
                            : "border-border bg-card hover:bg-surface-hover",
                        )}
                      >
                        <input
                          type="radio"
                          name="theme-preference"
                          value={option.value}
                          checked={active}
                          onChange={() => {
                            setTheme(option.value);
                            applyThemeToDocument(option.value);
                          }}
                          className="sr-only"
                        />
                        <span className="flex items-center justify-between gap-2">
                          <Icon
                            className={cn(
                              "size-5",
                              active ? "text-primary" : "text-muted-foreground",
                            )}
                            aria-hidden="true"
                          />
                          {active ? (
                            <Check className="size-4 text-primary" aria-hidden="true" />
                          ) : null}
                        </span>
                        <span className="font-label text-label-md text-foreground">
                          {option.label}
                        </span>
                        <span className="font-body text-label-sm text-muted-foreground">
                          {option.description}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Workspace Preferences</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <div className="flex items-start gap-3">
                <Checkbox
                  id="pref-compact-tables"
                  checked={compactTables}
                  onChange={(event) => setCompactTables(event.target.checked)}
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <Label htmlFor="pref-compact-tables">Compact tables</Label>
                  <p className="font-body text-body-sm text-muted-foreground">
                    Use denser row spacing in directory and history tables.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 border-t border-border pt-5">
                <Checkbox
                  id="pref-relative-timestamps"
                  checked={relativeTimestamps}
                  onChange={(event) => setRelativeTimestamps(event.target.checked)}
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <Label htmlFor="pref-relative-timestamps">
                    Relative timestamps
                  </Label>
                  <p className="font-body text-body-sm text-muted-foreground">
                    Show recent activity times such as “5 minutes ago” where
                    supported. Turn off to always show the date and time.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 border-t border-border pt-5">
                <Label htmlFor="pref-landing-page">Default landing page</Label>
                <Select
                  id="pref-landing-page"
                  value={validLandingPath}
                  onChange={(event) => setDefaultLandingPath(event.target.value)}
                >
                  {landingOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
                <p className="font-body text-label-sm text-muted-foreground">
                  Used after you sign in when you did not request a specific
                  protected page.
                </p>
              </div>

              <div className="flex flex-wrap justify-end border-t border-border pt-5">
                <Button type="button" variant="secondary" onClick={handleReset}>
                  <RotateCcw aria-hidden="true" />
                  Reset to defaults
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <aside className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Account</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <Avatar
                  initials={initials(user?.firstName, user?.lastName)}
                  size="lg"
                />
                <div className="min-w-0">
                  <p className="truncate font-label text-label-lg text-foreground">
                    {fullName(user, "Account")}
                  </p>
                  <p className="truncate font-body text-body-sm text-muted-foreground">
                    {user?.email ?? "—"}
                  </p>
                </div>
              </div>
              <dl className="flex flex-col gap-2.5 border-t border-border pt-4 font-body text-body-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Role</dt>
                  <dd className="text-foreground">{roleLabel(user?.role)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Access</dt>
                  <dd className="inline-flex items-center gap-1.5 text-foreground">
                    <ShieldCheck className="size-4 text-success" aria-hidden="true" />
                    Permission managed
                  </dd>
                </div>
              </dl>
              <Button asChild variant="secondary" className="justify-between">
                <Link to="/profile">
                  <span className="flex items-center gap-2">
                    <UserRound aria-hidden="true" />
                    View My Profile
                  </span>
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-start gap-3 p-5 font-body text-body-sm text-secondary-foreground">
              <ShieldCheck
                className="mt-0.5 size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              Your access token stays in memory and your session refresh token is
              held in a secure browser cookie. Preferences stored here contain no
              credentials.
            </CardContent>
          </Card>
        </aside>
      </div>
    </PageContainer>
  );
}
