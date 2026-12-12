/*
 * Keyboard, copy and paste in the Upload Data grid. The refactor will split
 * UploadDataTable.tsx and memoize its rows, so these tests pin the behaviour
 * that must not change: where focus goes, what Ctrl + C writes and what a
 * pasted block or value changes.
 *
 * Column order (positions in data-cell="record:column"):
 * 0 Litho From, 1 Litho To, 2 Litho Code, … 11 Lithology Comments,
 * 12 Granulo, 13 Hardness.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import UploadData from "../src/pages/UploadData/UploadData";
import { clearUploadDataDraft } from "../src/services/IndexDB/uploadDataDraftDb";
import { stubDesktopViewport } from "./viewport";

vi.mock("../src/services/Api/uploadData", () => ({
  importUploadData: vi.fn(async () => ({ message: "Upload confirmed" })),
}));
vi.mock("../src/services/Api/rawLithoApi", () => ({
  getRawLithoLookup: vi.fn(() => Promise.reject(new Error("offline"))),
}));
vi.mock("../src/services/currentUser", () => ({
  getCurrentWindowsUser: vi.fn(async () => null),
  getVerifiedWindowsIdentity: vi.fn(async () => ({
    userName: "BDOM\\jsmith",
    fullUsername: "BDOM\\jsmith",
  })),
}));

stubDesktopViewport();
beforeEach(() => clearUploadDataDraft());

const COMMENTS = 11;

function row(id: number, from: number, to: number, comments: unknown = "") {
  return {
    id,
    lithoFrom: from,
    lithoTo: to,
    lithoCode: "SS",
    colorCode: "GRY",
    redoxCode: "OX",
    lithologyComments: comments,
  };
}

function document(rows = [row(1, 0, 10, "abc"), row(2, 10, 20), row(3, 20, 30)]) {
  return {
    project: "P1",
    campaign: "C1",
    drillhole: "DH-1",
    created_at: "2026-01-01T00:00:00.000Z",
    modified_at: "2026-01-02T00:00:00.000Z",
    rows,
  };
}

async function open(value = document()) {
  const user = userEvent.setup();
  render(<UploadData />);
  const input = window.document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("file input missing");
  fireEvent.change(input, {
    target: {
      files: [new File([JSON.stringify(value)], "upload.json", { type: "application/json" })],
    },
  });
  await screen.findByLabelText("Lithology Comments, record 1");
  return user;
}

/* Text cells say "record N"; lookup cells (LookupAutocomplete) say "row N". */
const field = (label: string, record: number) =>
  screen.getByLabelText(`${label}, record ${record}`);

/* "record:column" of the focused cell (display positions, from 0). */
function focusedCell() {
  const active = window.document.activeElement;
  return active instanceof HTMLElement
    ? active.closest<HTMLElement>("[data-cell]")?.dataset.cell
    : undefined;
}

function copyText(target: Element) {
  let copied = "";
  fireEvent.copy(target, {
    clipboardData: { setData: (_type: string, text: string) => (copied = text) },
  });
  return copied;
}

const paste = (target: Element, text: string) =>
  fireEvent.paste(target, { clipboardData: { getData: () => text } });

describe("Upload Data grid keyboard", () => {
  it("moves down with ArrowDown and Enter and up with ArrowUp, in the same column", async () => {
    const user = await open();
    await user.click(field("Litho To (m)", 1));
    await user.keyboard("{ArrowDown}");
    expect(focusedCell()).toBe("1:1");
    await user.keyboard("{Enter}");
    expect(focusedCell()).toBe("2:1");
    await user.keyboard("{ArrowUp}");
    expect(focusedCell()).toBe("1:1");
  });

  it("stays put at the top and bottom of the table", async () => {
    const user = await open();
    await user.click(field("Litho From (m)", 1));
    await user.keyboard("{ArrowUp}");
    expect(focusedCell()).toBe("0:0");

    await user.click(field("Litho From (m)", 3));
    await user.keyboard("{ArrowDown}");
    expect(focusedCell()).toBe("2:0");
  });

  it("wraps Tab from the last column to the next record, and Shift + Tab back", async () => {
    const user = await open();
    await user.click(screen.getByLabelText("Hardness, row 1"));
    expect(focusedCell()).toBe("0:13");
    await user.tab();
    expect(focusedCell()).toBe("1:0");
    await user.tab({ shift: true });
    expect(focusedCell()).toBe("0:13");
  });

  it("leaves a text cell with ArrowRight / ArrowLeft only from the edge of its text", async () => {
    const user = await open();
    const comments = field("Lithology Comments", 1) as HTMLInputElement;
    await user.click(comments);

    comments.setSelectionRange(1, 1);
    await user.keyboard("{ArrowRight}");
    expect(focusedCell()).toBe(`0:${COMMENTS}`);

    comments.setSelectionRange(3, 3);
    await user.keyboard("{ArrowRight}");
    expect(focusedCell()).toBe(`0:${COMMENTS + 1}`);

    await user.click(comments);
    comments.setSelectionRange(0, 0);
    await user.keyboard("{ArrowLeft}");
    expect(focusedCell()).toBe(`0:${COMMENTS - 1}`);
  });
});

describe("Upload Data grid copy", () => {
  it("copies the selected cells as tab-separated text", async () => {
    await open();
    fireEvent.mouseDown(field("Litho From (m)", 1), { ctrlKey: true });
    fireEvent.mouseDown(field("Litho To (m)", 1), { ctrlKey: true });
    expect(copyText(field("Litho To (m)", 1))).toBe("0\t10");
    expect(await screen.findByText("Copied 2 cells.")).toBeInTheDocument();
  });

  it("writes unselected cells inside the copied rectangle as empty", async () => {
    await open();
    fireEvent.mouseDown(field("Litho From (m)", 1), { ctrlKey: true });
    fireEvent.mouseDown(field("Litho To (m)", 2), { ctrlKey: true });
    expect(copyText(field("Litho To (m)", 2))).toBe("0\t\n\t20");
  });

  it("leaves Ctrl + C to the browser when nothing is selected", async () => {
    await open();
    expect(copyText(field("Litho From (m)", 1))).toBe("");
  });
});

describe("Upload Data grid paste", () => {
  it("pastes a block with its top-left corner on the focused cell", async () => {
    const user = await open();
    await user.click(field("Litho From (m)", 1));
    paste(field("Litho From (m)", 1), "5\t8\n8\t12");

    expect(field("Litho From (m)", 1)).toHaveValue("5");
    expect(field("Litho To (m)", 1)).toHaveValue("8");
    expect(field("Litho From (m)", 2)).toHaveValue("8");
    expect(field("Litho To (m)", 2)).toHaveValue("12");
    expect(field("Litho From (m)", 3)).toHaveValue("20");
    expect(await screen.findByText("Pasted into 4 cells.")).toBeInTheDocument();
  });

  it("changes nothing when a block would run past the last record", async () => {
    const user = await open();
    await user.click(field("Litho From (m)", 3));
    paste(field("Litho From (m)", 3), "1\n2");

    expect(field("Litho From (m)", 3)).toHaveValue("20");
    expect(
      await screen.findByText("Paste exceeds the table; nothing was changed."),
    ).toBeInTheDocument();
  });

  it("changes nothing when a block would run past the last column", async () => {
    const user = await open();
    await user.click(screen.getByLabelText("Hardness, row 1"));
    paste(screen.getByLabelText("Hardness, row 1"), "1\t2");

    expect(
      await screen.findByText("Paste exceeds the table; nothing was changed."),
    ).toBeInTheDocument();
  });

  it("fills writable selected cells and skips a read-only one", async () => {
    // A value that is a JSON object is shown read-only and must survive.
    await open(document([row(1, 0, 10), row(2, 10, 20, { note: "kept" })]));
    const first = field("Lithology Comments", 1);
    const second = field("Lithology Comments", 2);
    fireEvent.mouseDown(first, { ctrlKey: true });
    fireEvent.mouseDown(second, { ctrlKey: true });
    paste(second, "clay");

    expect(first).toHaveValue("clay");
    expect(second).toHaveAttribute("readonly");
    expect(
      await screen.findByText("Pasted into 1 cell. 1 read-only cell was left unchanged."),
    ).toBeInTheDocument();
  });

  it("Escape clears the selection, so a single value goes back to the input", async () => {
    const user = await open();
    const first = field("Lithology Comments", 2);
    fireEvent.mouseDown(first, { ctrlKey: true });
    fireEvent.mouseDown(field("Lithology Comments", 3), { ctrlKey: true });
    expect(first.closest("td")).toHaveClass("upload-cell--selected");

    await user.click(first);
    await user.keyboard("{Escape}");
    expect(first.closest("td")).not.toHaveClass("upload-cell--selected");
  });
});
