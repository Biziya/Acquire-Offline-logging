import { useLayoutEffect, useState } from "react";

const MENU_GAP = 2;
const VIEWPORT_MARGIN = 8;
// Same as max-h-[220px] / min-w-[150px] in TABLE_DROPDOWN_MENU.
const MENU_MAX_HEIGHT = 220;
const MENU_MIN_WIDTH = 150;

/*
 * Fixed-position style that keeps a portalled menu next to its anchor input
 * while the window resizes or any ancestor scrolls. The menu opens below the
 * input, or above it when there is not enough room below; its height and
 * left edge are kept inside the window. Returns {} while
 * the menu is closed. `getAnchor` returning null (the anchor scrolled out of
 * a virtualised table) calls `onAnchorLost`.
 */
export function useAnchoredMenuStyle(
  isOpen: boolean,
  getAnchor: () => HTMLElement | null,
  onAnchorLost?: () => void,
) {
  const [style, setStyle] = useState<React.CSSProperties>({});

  useLayoutEffect(() => {
    if (!isOpen) return undefined;

    function positionMenu() {
      const anchor = getAnchor();
      if (!anchor?.isConnected) {
        onAnchorLost?.();
        return;
      }

      const rect = anchor.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const viewportWidth = window.innerWidth;
      const width = Math.max(rect.width, MENU_MIN_WIDTH);
      const left = Math.max(
        VIEWPORT_MARGIN,
        Math.min(rect.left, viewportWidth - width - VIEWPORT_MARGIN),
      );
      const spaceBelow = viewportHeight - rect.bottom - MENU_GAP - VIEWPORT_MARGIN;
      const spaceAbove = rect.top - MENU_GAP - VIEWPORT_MARGIN;

      // Opens upward when the list would not fit below and there is more
      // room above (a cell in the last visible rows).
      if (spaceBelow < MENU_MAX_HEIGHT && spaceAbove > spaceBelow) {
        setStyle({
          bottom: viewportHeight - rect.top + MENU_GAP,
          left,
          width,
          maxHeight: Math.min(MENU_MAX_HEIGHT, spaceAbove),
        });
        return;
      }

      setStyle({
        top: rect.bottom + MENU_GAP,
        left,
        width,
        maxHeight: Math.max(0, Math.min(MENU_MAX_HEIGHT, spaceBelow)),
      });
    }

    positionMenu();
    window.addEventListener("resize", positionMenu);
    window.addEventListener("scroll", positionMenu, true);

    return () => {
      window.removeEventListener("resize", positionMenu);
      window.removeEventListener("scroll", positionMenu, true);
    };
    // Re-run only when opening or the anchor changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, getAnchor]);

  return style;
}
