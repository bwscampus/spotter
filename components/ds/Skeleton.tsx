import { Table, Td, Th } from "./Table";

// =============================================================================
// Loading placeholders (docs/DESIGN_HANDOFF.md, X-System): flat grey bars in
// the same layout as the real thing, so nothing jumps when the data arrives.
// No shimmer, no pulse. Wrap one in <Delayed> so it only shows after 300 ms.
// =============================================================================

/** One grey bar. `width` is any CSS width: "44%", "70px". */
export function SkeletonBar({ width, height = 14 }: { width: string; height?: number }) {
  return <div className="bg-sb-rule-2" style={{ width, height }} />;
}

// Different lengths, so the first column doesn't look like a solid block.
const FIRST_COLUMN_WIDTHS = ["44%", "36%", "52%", "30%", "40%", "48%", "34%"];

/** A table's header with grey rows under it. `columns` are the real table's headers. */
export function TableSkeleton({ columns, rows = 6 }: { columns: readonly string[]; rows?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading">
      <Table caption="Loading">
        <thead>
          <tr>
            {columns.map((column) => (
              <Th key={column}>{column}</Th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, row) => (
            <tr key={row}>
              {columns.map((column, index) => (
                <Td key={column}>
                  <SkeletonBar width={index === 0 ? FIRST_COLUMN_WIDTHS[row % FIRST_COLUMN_WIDTHS.length] : "70px"} />
                </Td>
              ))}
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
