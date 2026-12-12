import type { Virtualizer } from "@tanstack/react-virtual";

/*
 * Shared by the virtualized tables (Raw Litho, Upload Data, Database Viewer).
 *
 * Only the rows in view (plus overscan) are in the DOM. Two spacer rows
 * (SpacerRow) stand in for the rest, which keeps real <table> layout and the
 * sticky header. This gives the rendered rows and the height of each spacer.
 */
export function getVirtualWindow<S extends Element>(virtualizer: Virtualizer<S, Element>) {
  const items = virtualizer.getVirtualItems();
  return {
    items,
    paddingTop: items[0]?.start ?? 0,
    paddingBottom: virtualizer.getTotalSize() - (items.at(-1)?.end ?? 0),
  };
}
