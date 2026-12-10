import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Sidebar from "./components/Sidebar";
import KeyboardShortcuts from "./components/KeyboardShortcuts";
import UserAvatar from "./components/UserAvatar";
import NewYearGreeting from "./components/NewYearGreeting/NewYearGreeting";
import RawLitho from "./pages/RawLitho/RawLitho";
import UploadData from "./pages/UploadData/UploadData";
import DatabaseViewer from "./pages/DatabaseViewer/DatabaseViewer";
import AccessDenied from "./pages/AccessDenied/AccessDenied";
import { useAccessCheck } from "./hooks/useAccessCheck";

/*
 * Raw Extraction is behind VITE_ENABLE_RAW_EXTRACTION, off by default (see
 * isRawExtractionEnabled in config/env.ts, which the sidebar uses). The check
 * is repeated inline here on purpose: only a same-module import.meta.env
 * comparison is folded before chunking, so with the flag off the import() is
 * dropped and the page is not in the build at all. /raw-extraction then falls
 * through to the "*" redirect. This hides the page, it does not protect it:
 * restrict the backend endpoint if the data is sensitive.
 */
const RawExtraction = import.meta.env.VITE_ENABLE_RAW_EXTRACTION === "true"
  ? lazy(() => import("./pages/RawExtraction/RawExtraction"))
  : null;

// The root and any unknown address open Raw Litho.
// Only members of an allowed AD group see the app (services/websiteAccess.ts).
function App() {
  const { access, retry } = useAccessCheck();

  if (access?.status !== "allowed") {
    return <AccessDenied access={access} onRetry={retry} />;
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar />

      <main className="relative flex h-screen min-w-0 flex-1 flex-col overflow-hidden px-4 pt-3 pb-3 [&_h1]:pr-24">
        <KeyboardShortcuts />
        <UserAvatar />
        <NewYearGreeting />
        <Routes>
          <Route path="/raw-litho" element={<RawLitho />} />
          {RawExtraction && (
            <Route
              path="/raw-extraction"
              element={
                <Suspense fallback={null}>
                  <RawExtraction />
                </Suspense>
              }
            />
          )}
          <Route path="/database-viewer" element={<DatabaseViewer />} />
          <Route path="/upload-data" element={<UploadData />} />
          <Route path="*" element={<Navigate to="/raw-litho" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default App;
