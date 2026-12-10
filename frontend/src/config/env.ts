/*
 * Every VITE_* variable the app reads at runtime, typed and defaulted in one
 * place. Vite inlines these at build time, so a change needs a rebuild.
 * VITE_API_PROXY_TARGET is read by vite.config.ts only (dev-server proxy).
 * Plain top-level constants (not an object) so the bundler can fold them and
 * drop code behind a flag that is off.
 */

const configuredBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "")
  .trim()
  .replace(/\/+$/, "");

/*
 * API origin without a trailing slash; "" means same origin. During
 * `npm run dev` it is always "", so Vite's dev-server proxy handles /api and
 * the browser never makes a cross-origin call (localhost:5173 → 7047).
 */
export const apiBaseUrl: string = import.meta.env.DEV ? "" : configuredBaseUrl;

/*
 * VITE_ENABLE_RAW_EXTRACTION: shows the Raw Extraction page (sidebar link and
 * route). Default false; set it to true in .env.local. When false the page is
 * not in the build at all.
 *
 * Hiding a page in the frontend is NOT security: anyone can read the shipped
 * JavaScript or call the API directly. If the data behind the page is
 * sensitive, the backend endpoint must be restricted too.
 */
export const isRawExtractionEnabled: boolean =
  import.meta.env.VITE_ENABLE_RAW_EXTRACTION === "true";
