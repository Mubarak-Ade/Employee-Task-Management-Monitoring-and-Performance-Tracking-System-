import * as React from "react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function useMediaQuery(query: string): boolean {
  const getMatch = () =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(query).matches
      : false;
  const [matches, setMatches] = React.useState(getMatch);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(query);
    const listener = (event: MediaQueryListEvent) => setMatches(event.matches);
    setMatches(media.matches);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [query]);

  return matches;
}

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · empts`;
    return () => {
      document.title = "empts — Enterprise Operations & Task System";
    };
  }, [title]);
}

export function useDialogOpenState(initial = false) {
  const [open, setOpen] = useState(initial);
  return { open, setOpen, onOpenChange: setOpen };
}

export function cnOptional(...values: Array<string | false | null | undefined>) {
  return cn(values.filter(Boolean).join(" "));
}
