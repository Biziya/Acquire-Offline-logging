/* Stands in for the rows scrolled out of a virtualized table (see virtualWindow.ts). */
function SpacerRow({ height, colSpan }: { height: number; colSpan: number }) {
  if (height <= 0) return null;
  return (
    <tr aria-hidden="true" data-spacer style={{ height }}>
      <td colSpan={colSpan} />
    </tr>
  );
}

export default SpacerRow;
