import type { SheetRowData } from "~/features/translations/translation-types";
import { LOCALES } from "~/features/landing/demo-project";
import { SheetGridCell } from "~/features/translations/components/SheetGridCell";

export function HeroRows({ rows }: { rows: SheetRowData[] }) {
  return (
    <table className="tr-rows w-full table-fixed border-separate border-spacing-0 text-sm">
      <thead>
        <tr className="text-caption text-fg-subtle text-left">
          <th className="tr-key bg-raised/60 px-6 py-2.5 font-medium max-lg:hidden">
            Key
          </th>
          {LOCALES.map((locale) => (
            <th
              key={locale.code}
              className="bg-raised/60 px-3 py-2.5 font-medium"
            >
              <span className="text-fg-muted font-mono uppercase">
                {locale.code}
              </span>{" "}
              {locale.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <th className="text-caption border-line border-b px-6 text-left font-mono font-normal max-lg:hidden">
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
