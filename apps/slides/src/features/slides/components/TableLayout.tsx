import type { SlideOf } from "~/features/decks/deck";
import type { LayoutProps } from "~/features/slides/parts";
import { cn } from "@soroi/ui";
import { built, field, match, u } from "~/features/slides/parts";

const NUMBER = /^[^\p{L}]*[\d][\d\s.,]*[^\p{L}]{0,3}$/u;

export function TableLayout({ slide, shown }: LayoutProps<SlideOf<"table">>) {
  // A column is numeric when every cell in it looks like a number. Numbers align right.
  const numeric = slide.columns.map(
    (_, column) =>
      column > 0 && slide.rows.every((row) => NUMBER.test(row[column] ?? "")),
  );
  return (
    <div className="s-pad">
      <h2
        className="s-t2"
        style={{ maxWidth: u(1500) }}
        {...field("title")}
        {...match("title", slide.title)}
      >
        {slide.title}
      </h2>
      <table className="s-table" {...field("table")}>
        <thead>
          <tr>
            {slide.columns.map((column, at) => (
              <th key={at} className={cn(numeric[at] && "is-number")}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {slide.rows.map((row, at) => (
            <tr
              key={at}
              className={built(
                slide,
                at,
                shown,
                cn(slide.highlightRow === at + 1 && "is-highlight"),
              )}
            >
              {slide.columns.map((_, column) => (
                <td key={column} className={cn(numeric[column] && "is-number")}>
                  {row[column] ?? ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {slide.source ? (
        <p
          className="s-t5 s-faint"
          style={{ marginTop: "auto" }}
          {...field("source")}
        >
          {slide.source}
        </p>
      ) : null}
    </div>
  );
}
