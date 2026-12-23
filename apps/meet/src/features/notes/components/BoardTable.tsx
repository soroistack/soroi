import type { TableBlock } from "~/features/notes/board";

export function BoardTable({ block }: { block: TableBlock }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 @2xl:col-span-2">
      {block.heading ? (
        <h3 className="text-lg font-semibold wrap-anywhere">{block.heading}</h3>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="text-fg-muted text-sm">
            <tr>
              {block.columns.map((column, index) => (
                <th key={index} className="px-3 py-1.5 font-medium">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, index) => (
              <tr key={index} className="odd:bg-raised/60">
                {row.map((cell, cellIndex) => (
                  <td
                    key={cellIndex}
                    className="first:rounded-l-control last:rounded-r-control px-3 py-2 align-top wrap-anywhere first:font-medium"
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
