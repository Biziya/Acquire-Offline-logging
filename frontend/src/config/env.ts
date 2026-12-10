/*
 * Every VITE_* variable the app reads at runtime, typed and defaulted in one
 * place. Vite inlines these at build time, so a change needs a rebuild.
 * VITE_API_PROXY_TARGET is read by vite.config.ts only (dev-server proxy).
 */
interface AppEnv {
  /* Production API origin, without a trailing slash; "" = same origin. */
  readonly apiBaseUrl: string;
  /*
   * Shows the Raw Extraction page (sidebar link and route). Default off.
   * Hiding a page in the frontend is NOT security: anyone can read the
   * shipped JavaScript. If the data behind it is sensitive, the backend
   * endpoint must also be restricted.
   */
  readonly enableRawExtraction: boolean;
}

const configuredBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "")
  .trim()
  .replace(/\/+$/, "");

export const env: AppEnv = {
  // During `npm run dev`, always use relative /api URLs so Vite's dev-server
  // proxy handles the request. This prevents browser CORS errors between
  // localhost:5173 and the ASP.NET Core backend on localhost:7047.
  apiBaseUrl: import.meta.env.DEV ? "" : configuredBaseUrl,
  enableRawExtraction: import.meta.env.VITE_ENABLE_RAW_EXTRACTION === "true",
};
