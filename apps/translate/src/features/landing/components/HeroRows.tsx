import type { SheetRowData } from "~/features/translations/translation-types";
import { LOCALES } from "~/features/landing/demo-project";
import { SheetGridCell } from "~/features/translations/components/SheetGridCell";

// Rows of the sheet around the one that changes.
export function HeroRows({
  rows,
  header = false,
}: {
  rows: SheetRowData[];
  header?: boolean;
}) {
  return (
    <table className="tr-rows w-full table-fixed border-separate border-spacing-0 text-sm max-lg:hidden">
      <colgroup>
        <col className="w-52" />
        {LOCALES.map((locale) => (
          <col key={locale.code} />
        ))}
      </colgroup>
      {header ? (
        <thead>
          <tr className="text-caption text-fg-subtle text-left">
            <th className="bg-raised/60 rounded-tl-panel px-8 py-2.5 font-medium">
              Key
            </th>
            {LOCALES.map((locale) => (
              <th
                key={locale.code}
                className="bg-raised/60 last:rounded-tr-panel px-3 font-medium"
              >
                <span className="text-fg-muted font-mono uppercase">
                  {locale.code}
                </span>{" "}
                {locale.name}
              </th>
            ))}
          </tr>
        </thead>
      ) : null}
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <th className="text-caption border-line border-b px-8 text-left font-mono font-normal">
              {row.key}
            </th>
            {LOCALES.map((locale) => (
              <SheetGridCell
                key={locale.code}
                cell={row.cells[locale.code] ?? null}
                pending={null}
                selected={false}
                staleSince={[]}
              />
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
