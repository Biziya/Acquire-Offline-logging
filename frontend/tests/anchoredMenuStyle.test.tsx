import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAnchoredMenuStyle } from "../src/components/useAnchoredMenuStyle";

function anchorAt(top: number, left = 100, width = 80, height = 30) {
  const anchor = document.createElement("input");
  document.body.append(anchor);
  anchor.getBoundingClientRect = () =>
    ({ top, bottom: top + height, left, right: left + width, width, height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
  return anchor;
}

describe("useAnchoredMenuStyle", () => {
  beforeEach(() => {
    vi.stubGlobal("innerHeight", 800);
    vi.stubGlobal("innerWidth", 1200);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("opens below a cell with room under it", () => {
    const anchor = anchorAt(100);
    const getAnchor = () => anchor;
    const { result } = renderHook(() => useAnchoredMenuStyle(true, getAnchor));

    expect(result.current).toMatchObject({ top: 132, left: 100, width: 150, maxHeight: 220 });
    expect(result.current.bottom).toBeUndefined();
  });

  it("opens above a cell near the bottom of the window", () => {
    const anchor = anchorAt(740);
    const getAnchor = () => anchor;
    const { result } = renderHook(() => useAnchoredMenuStyle(true, getAnchor));

    expect(result.current).toMatchObject({ bottom: 62, maxHeight: 220 });
    expect(result.current.top).toBeUndefined();
  });

  it("keeps the menu inside the window on the right and in a short window", () => {
    vi.stubGlobal("innerHeight", 200);
    const anchor = anchorAt(100, 1150);
    const getAnchor = () => anchor;
    const { result } = renderHook(() => useAnchoredMenuStyle(true, getAnchor));

    // 1200 - 150 - 8 margin
    expect(result.current.left).toBe(1042);
    // 90px above the cell beats 60px below it; the list scrolls inside.
    expect(result.current).toMatchObject({ bottom: 102, maxHeight: 90 });
  });
});
