/*
 * Clipboard text as a grid, shared by the Raw Litho and Upload Data tables.
 */

/*
 * Rows of cells: newlines separate rows, tabs separate columns.
 *
 * Excel wraps a cell holding a line break, tab or quote in double quotes and
 * doubles the quotes inside ("a ""b""" is a "b"). Such a cell is read as one
 * value, so a multi-line comment does not split into extra rows. A quote that
 * does not start a cell is plain text.
 */
export function parseClipboardText(text: string) {
  const source = text.replace(/\r\n?/g, "\n");
  const grid: string[][] = [];
  let row: string[] = [];
  let index = 0;

  while (index <= source.length) {
    let value = "";

    if (source[index] === '"' && hasClosingQuote(source, index)) {
      index += 1;
      for (;;) {
        const quote = source.indexOf('"', index);
        value += source.slice(index, quote);
        index = quote + 1;
        if (source[index] !== '"') break;
        value += '"';
        index += 1;
      }
    } else {
      let end = index;
      while (end < source.length && source[end] !== "\t" && source[end] !== "\n") end += 1;
      value = source.slice(index, end);
      index = end;
    }

    row.push(value);
    const separator = source[index];
    index += 1;
    if (separator !== "\t") {
      grid.push(row);
      row = [];
    }
  }

  // Excel ends a copied range with a line break.
  const last = grid[grid.length - 1];
  if (grid.length > 1 && last?.length === 1 && last[0] === "") grid.pop();

  return grid;
}

/*
 * Whether the quote at `start` opens a quoted cell: a closing quote follows
 * that ends the cell (then a tab, a line break or the end of the text).
 */
function hasClosingQuote(source: string, start: number) {
  let index = start + 1;
  for (;;) {
    const quote = source.indexOf('"', index);
    if (quote === -1) return false;
    if (source[quote + 1] === '"') {
      index = quote + 2;
      continue;
    }
    const next = source[quote + 1];
    return next === undefined || next === "\t" || next === "\n";
  }
}

export function isTabularClipboard(grid: string[][]) {
  return grid.length > 1 || (grid[0]?.length ?? 0) > 1;
}
