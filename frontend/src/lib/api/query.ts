export type QueryValue = string | number | boolean | null | undefined;

export type QueryParams = Record<string, QueryValue | QueryValue[]>;

export function buildQuery(params?: QueryParams): string {
  if (!params) return "";
  const search = new URLSearchParams();
  for (const [key, rawValue] of Object.entries(params)) {
    if (rawValue === undefined || rawValue === null || rawValue === "") continue;
    if (Array.isArray(rawValue)) {
      for (const value of rawValue) {
        if (value === undefined || value === null || value === "") continue;
        search.append(key, String(value));
      }
    } else {
      search.append(key, String(rawValue));
    }
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}
