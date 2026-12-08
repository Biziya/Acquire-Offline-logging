import { Navigate, Route, Routes } from "react-router-dom";
import Sidebar from "./components/Sidebar";
import KeyboardShortcuts from "./components/KeyboardShortcuts";
import UserAvatar from "./components/UserAvatar";
import NewYearGreeting from "./components/NewYearGreeting/NewYearGreeting";
import RawLitho from "./pages/RawLitho/RawLitho";
import RawExtraction from "./pages/RawExtraction/RawExtraction";
import UploadData from "./pages/UploadData/UploadData";
import DatabaseViewer from "./pages/DatabaseViewer/DatabaseViewer";
import AccessDenied from "./pages/AccessDenied/AccessDenied";
import { useAccessCheck } from "./hooks/useAccessCheck";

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
          <Route path="/raw-extraction" element={<RawExtraction />} />
          <Route path="/database-viewer" element={<DatabaseViewer />} />
          <Route path="/upload-data" element={<UploadData />} />
          <Route path="*" element={<Navigate to="/raw-litho" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default App;
