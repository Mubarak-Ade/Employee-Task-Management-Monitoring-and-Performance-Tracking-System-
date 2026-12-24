import { PageContainer, PageHeader } from "@/components/shared/page";
import { Alert } from "@/components/ui/alert";
import { AccountSummaryCard } from "@/features/settings/components/AccountSummaryCard";
import { AppearanceSettingsCard } from "@/features/settings/components/AppearanceSettingsCard";
import { SecurityNoticeCard } from "@/features/settings/components/SecurityNoticeCard";
import { WorkspacePreferencesCard } from "@/features/settings/components/WorkspacePreferencesCard";
import { usePageTitle } from "@/hooks";
import { useAuthStore } from "@/stores/auth-store";
import {
  LANDING_PAGE_OPTIONS,
  applyThemeToDocument,
  useUIStore,
} from "@/stores/ui-store";

export function AccountSettingsPage() {
  usePageTitle("Account Settings");
  const user = useAuthStore((state) => state.user);
  const theme = useUIStore((state) => state.theme);
  const compactTables = useUIStore((state) => state.compactTables);
  const relativeTimestamps = useUIStore((state) => state.relativeTimestamps);
  const defaultLandingPath = useUIStore((state) => state.defaultLandingPath);
  const setTheme = useUIStore((state) => state.setTheme);
  const setCompactTables = useUIStore((state) => state.setCompactTables);
  const setRelativeTimestamps = useUIStore(
    (state) => state.setRelativeTimestamps,
  );
  const setDefaultLandingPath = useUIStore(
    (state) => state.setDefaultLandingPath,
  );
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
          <AppearanceSettingsCard theme={theme} onThemeChange={setTheme} />
          <WorkspacePreferencesCard
            compactTables={compactTables}
            relativeTimestamps={relativeTimestamps}
            validLandingPath={validLandingPath}
            landingOptions={landingOptions}
            onCompactTablesChange={setCompactTables}
            onRelativeTimestampsChange={setRelativeTimestamps}
            onLandingPathChange={setDefaultLandingPath}
            onReset={handleReset}
          />
        </div>

        <aside className="flex flex-col gap-6">
          <AccountSummaryCard user={user} />
          <SecurityNoticeCard />
        </aside>
      </div>
    </PageContainer>
  );
}
