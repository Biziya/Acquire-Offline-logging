/*
 * A dropdown cell and the drillhole search keep text you can edit, reset when
 * the saved value changes from outside (paste, undo, another drillhole). The
 * reset used to run in an effect: the screen was first updated with the old
 * text, then once more with the new. It now happens in the same update.
 */
import { Profiler } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import LookupAutocomplete from "../src/components/dataTable/LookupAutocomplete";
import RawLithoFilters from "../src/pages/RawLitho/RawLithoFilters";

function cell(value: string) {
  return (
    <LookupAutocomplete
      rowIndex={0}
      lookup={{ fieldKey: "lithoCode", codeProperty: "code", label: "Litho Code" }}
      records={["SS", "CL"].map((code) => ({ code }))}
      value={value}
      onValueChange={vi.fn()}
      isEnabled
      isLoading={false}
      error=""
    />
  );
}

const drillholes = [
  { holeId: "DH-1", projectCode: "P", campaign: "C" },
  { holeId: "DH-2", projectCode: "P", campaign: "C" },
];

function search(selectedHoleId: string) {
  return (
    <RawLithoFilters
      drillholes={drillholes}
      selectedHoleId={selectedHoleId}
      selectedDrillhole={drillholes.find((hole) => hole.holeId === selectedHoleId) ?? null}
      isLoading={false}
      error=""
      onDrillholeChange={vi.fn()}
    />
  );
}

/* Screen updates (React commits) while rendering, then while re-rendering. */
function countUpdates(first: React.ReactNode, second: React.ReactNode) {
  let updates = 0;
  const onRender = () => (updates += 1);
  const { rerender } = render(<Profiler id="x" onRender={onRender}>{first}</Profiler>);
  const onMount = updates;
  updates = 0;
  rerender(<Profiler id="x" onRender={onRender}>{second}</Profiler>);
  return { onMount, onChange: updates };
}

describe("text reset when the saved value changes", () => {
  it("a dropdown cell shows the new value in one update", () => {
    const { onMount, onChange } = countUpdates(cell("SS"), cell("CL"));
    expect(screen.getByRole("combobox")).toHaveValue("CL");
    expect(onMount).toBe(1);
    expect(onChange).toBe(1);
  });

  it("the drillhole search shows the new drillhole in one update", () => {
    const { onMount, onChange } = countUpdates(search("DH-1"), search("DH-2"));
    expect(screen.getByRole("combobox")).toHaveValue("DH-2");
    expect(onMount).toBe(1);
    expect(onChange).toBe(1);
  });
});
