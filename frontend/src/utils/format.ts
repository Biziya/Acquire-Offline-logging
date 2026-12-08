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

const NAME_PARTS = /[._\-\s]+/;

/*
 * Two letters for the user's round icon, from the account name without its
 * domain: "olivier.vansteenlandt" → "OV", "jdoe" → "JD", "Bek" → "BE".
 */
export function userInitials(username: string) {
  const [first = "", second = ""] = username.split(NAME_PARTS).filter(Boolean);
  const initials = second ? `${first.charAt(0)}${second.charAt(0)}` : first.slice(0, 2);
  return initials.toUpperCase();
}
