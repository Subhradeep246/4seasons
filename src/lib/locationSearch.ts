export type SearchResult = {
  label: string;
  coordinates: [number, number];
  bin?: string;
};
export function normalizeLocations(data: any): SearchResult[] {
  const seen = new Set<string>();
  return (Array.isArray(data?.features) ? data.features : []).flatMap(
    (f: any) => {
      const p = f.properties || {},
        c = f.geometry?.coordinates,
        label = p.label || p.name,
        bin = p.addendum?.pad?.bin?.toString();
      if (
        typeof label !== "string" ||
        !Array.isArray(c) ||
        !Number.isFinite(c[0]) ||
        !Number.isFinite(c[1]) ||
        Math.abs(c[0]) > 180 ||
        Math.abs(c[1]) > 90
      )
        return [];
      const key = bin || `${label.toLowerCase()}:${c[0]},${c[1]}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ label, coordinates: [c[0], c[1]] as [number, number], bin }];
    },
  );
}
export async function searchLocations(
  text: string,
  signal?: AbortSignal,
): Promise<SearchResult[]> {
  const query = text.trim();
  if (query.length < 2) return [];
  const requestSignal = AbortSignal.any([
    ...(signal ? [signal] : []),
    AbortSignal.timeout(8000),
  ]);
  for (const endpoint of ["autocomplete", "search"]) {
    const url = new URL(`https://geosearch.planninglabs.nyc/v2/${endpoint}`);
    url.search = new URLSearchParams({
      text: query,
      "focus.point.lat": "40.7484",
      "focus.point.lon": "-73.9857",
      "boundary.rect.min_lat": "40.49",
      "boundary.rect.max_lat": "40.93",
      "boundary.rect.min_lon": "-74.30",
      "boundary.rect.max_lon": "-73.68",
      size: "6",
    }).toString();
    const response = await fetch(url, { signal: requestSignal });
    if (!response.ok)
      throw new Error("Location search is temporarily unavailable.");
    const results = normalizeLocations(await response.json());
    if (results.length) return results;
  }
  return [];
}
