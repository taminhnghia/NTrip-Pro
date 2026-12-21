/**
 * Vietnamese accent-insensitive normalization for global search & filtering.
 * Example: normalizeSearchText("Đà Lạt") === "da lat"
 */
export function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .trim();
}

export function matchesSearch(haystack: string | undefined | null, query: string): boolean {
  if (!query.trim()) return true;
  if (!haystack) return false;
  return normalizeSearchText(haystack).includes(normalizeSearchText(query));
}
