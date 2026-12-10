import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { isRawExtractionEnabled } from "../src/config/env";
import { stubDesktopViewport } from "./viewport";

// Default build: VITE_ENABLE_RAW_EXTRACTION is not set, so Raw Extraction is
// hidden. navigation.test.tsx covers the page with the flag on.
stubDesktopViewport();

vi.mock("../src/pages/RawLitho/RawLitho", () => ({ default: () => <h1>Raw Litho page</h1> }));
vi.mock("../src/pages/RawExtraction/RawExtraction", () => ({ default: () => <h1>Raw Extraction page</h1> }));
vi.mock("../src/pages/DatabaseViewer/DatabaseViewer", () => ({ default: () => <h1>Database Viewer page</h1> }));
vi.mock("../src/pages/UploadData/UploadData", () => ({ default: () => <h1>Upload Data page</h1> }));
vi.mock("../src/components/StatusIndicator", () => ({ default: () => null }));
vi.mock("../src/hooks/useCurrentUser", () => ({ useCurrentUser: () => null }));
vi.mock("../src/hooks/useCachedWindowsIdentity", () => ({ useCachedWindowsIdentity: () => null }));
vi.mock("../src/hooks/useAccessCheck", () => ({
  useAccessCheck: () => ({
    access: { status: "allowed", userName: "BDOM\\jdoe", source: "backend" },
    retry: () => undefined,
  }),
}));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe("Raw Extraction hidden by default", () => {
  it("is off when VITE_ENABLE_RAW_EXTRACTION is not set", () => {
    expect(isRawExtractionEnabled).toBe(false);
  });

  it("leaves Raw Extraction out of the sidebar", () => {
    renderAt("/raw-litho");

    const links = screen.getAllByRole("link").map((link) => link.textContent);
    expect(links).toEqual(["Raw Litho", "Database Viewer", "Upload Data"]);
  });

  it("sends /raw-extraction to Raw Litho", () => {
    renderAt("/raw-extraction");

    expect(screen.getByRole("heading", { name: "Raw Litho page" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Raw Extraction page" })).toBeNull();
  });
});
