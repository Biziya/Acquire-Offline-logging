import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { uiConfig } from "../src/config/uiConfig";
import { stubDesktopViewport } from "./viewport";

// Raw Extraction is hidden by default; this file runs with it shown
// (VITE_ENABLE_RAW_EXTRACTION=true). navigationHidden.test.tsx covers "off".
// Hoisted so the flag is set before App and the sidebar are imported.
vi.hoisted(() => {
  vi.stubEnv("VITE_ENABLE_RAW_EXTRACTION", "true");
});

// The Raw Litho table is virtualized: give jsdom a desktop-sized box.
stubDesktopViewport();

// The pages themselves are tested elsewhere; here only which one opens.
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

describe("Application navigation", () => {
  it("is branded AcQuire WEB and lists the four pages without Home", () => {
    renderAt("/raw-litho");

    expect(uiConfig.appName).toBe("AcQuire WEB");
    expect(screen.getByText("AcQuire WEB")).toBeInTheDocument();
    const links = screen.getAllByRole("link").map((link) => link.textContent);
    expect(links).toEqual(["Raw Litho", "Raw Extraction", "Database Viewer", "Upload Data"]);
    expect(screen.getByRole("link", { name: "Raw Litho" })).toHaveClass("bg-rl-side-hover");
    expect(screen.getByText("AcQuire WEB")).toHaveClass("font-bold");
    for (const name of ["Raw Litho", "Raw Extraction", "Database Viewer", "Upload Data"]) {
      const link = screen.getByRole("link", { name });
      expect(link.querySelector("span")).toHaveClass("font-semibold");
      expect(link.querySelector("svg")).toHaveClass("size-5");
    }
    expect(screen.getByRole("button", { name: "Help and shortcuts" })).toBeInTheDocument();
  });

  it.each(["/", "/unknown"])("opens Raw Litho at %s instead of a blank page", (path) => {
    renderAt(path);

    expect(screen.getByRole("heading", { name: "Raw Litho page" })).toBeInTheDocument();
  });

  it("keeps the other routes", () => {
    renderAt("/database-viewer");
    expect(screen.getByRole("heading", { name: "Database Viewer page" })).toBeInTheDocument();
  });

  it("opens Raw Extraction at its route (lazy-loaded)", async () => {
    renderAt("/raw-extraction");
    expect(await screen.findByRole("heading", { name: "Raw Extraction page" })).toBeInTheDocument();
  });
});
