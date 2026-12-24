import { formatDateAuto } from "@/lib/utils";
import { useUIStore } from "@/stores/ui-store";

export function useTimestampFormatter(
  relativeOverride?: boolean,
): (value: string | Date | null | undefined, fallback?: string) => string {
  const relativePreference = useUIStore((state) => state.relativeTimestamps);
  const relative = relativeOverride ?? relativePreference;
  return (value, fallback) => formatDateAuto(value, relative, fallback);
}
