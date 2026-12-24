import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Label, Select } from "@/components/ui/input";

export function WorkspacePreferencesCard({
  compactTables,
  relativeTimestamps,
  validLandingPath,
  landingOptions,
  onCompactTablesChange,
  onRelativeTimestampsChange,
  onLandingPathChange,
  onReset,
}: {
  compactTables: boolean;
  relativeTimestamps: boolean;
  validLandingPath: string;
  landingOptions: readonly { value: string; label: string }[];
  onCompactTablesChange: (value: boolean) => void;
  onRelativeTimestampsChange: (value: boolean) => void;
  onLandingPathChange: (value: string) => void;
  onReset: () => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Workspace Preferences</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex items-start gap-3">
          <Checkbox
            id="pref-compact-tables"
            checked={compactTables}
            onChange={(event) => onCompactTablesChange(event.target.checked)}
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
            onChange={(event) =>
              onRelativeTimestampsChange(event.target.checked)
            }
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
            onChange={(event) => onLandingPathChange(event.target.value)}
          >
            {landingOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <p className="font-body text-label-sm text-muted-foreground">
            Used after you sign in when you did not request a specific protected
            page.
          </p>
        </div>

        <div className="flex flex-wrap justify-end border-t border-border pt-5">
          <Button type="button" variant="secondary" onClick={onReset}>
            <RotateCcw aria-hidden="true" />
            Reset to defaults
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
