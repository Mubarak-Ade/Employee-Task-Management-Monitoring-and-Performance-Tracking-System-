import { Check, Laptop, Moon, Sun } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  applyThemeToDocument,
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

export function AppearanceSettingsCard({
  theme,
  onThemeChange,
}: {
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="font-body text-body-sm text-muted-foreground">
          Choose how empts looks on this device. System follows your operating
          system preference and updates automatically.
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
                      onThemeChange(option.value);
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
  );
}
