// Thousands separators for counts shown in the UI (1,234).
export const formatCount = new Intl.NumberFormat("en-US").format;

/*
 * Table cells (codes, depths, numbers) never hold spaces. Typed spaces are
 * dropped, and so are the ones a paste brings along ("26C " from Excel).
 * Free-text comment fields do not use this.
 */
export function removeWhitespace(value: string) {
  return value.replace(/\s+/g, "");
}
