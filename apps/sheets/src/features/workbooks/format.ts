// How a cell looks. The desktop app (soroi-desktop apps/soroi-sheets, formula/format.rs) has the same
// fields and number formats. Change both together.

export const ALIGNS = ["left", "center", "right"] as const;
export const NUMBER_FORMATS = ["number", "percent", "euro"] as const;
export const FILLS = [
  "yellow",
  "green",
  "blue",
  "red",
  "purple",
  "gray",
] as const;

export type Align = (typeof ALIGNS)[number];
export type NumberFormat = (typeof NUMBER_FORMATS)[number];
export type Fill = (typeof FILLS)[number];

export type CellFormat = {
  bold: boolean;
  italic: boolean;
  align: Align | null;
  numberFormat: NumberFormat | null;
  fill: Fill | null;
};

export const PLAIN: CellFormat = {
  bold: false,
  italic: false,
  align: null,
  numberFormat: null,
  fill: null,
};

export function formatOf(
  cell: Partial<CellFormat> | null | undefined,
): CellFormat {
  return {
    bold: cell?.bold ?? false,
    italic: cell?.italic ?? false,
    align: cell?.align ?? null,
    numberFormat: cell?.numberFormat ?? null,
    fill: cell?.fill ?? null,
  };
}

export function isPlain(cell: Partial<CellFormat>) {
  return (
    !cell.bold &&
    !cell.italic &&
    !cell.align &&
    !cell.numberFormat &&
    !cell.fill
  );
}

function grouped(digits: string) {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** Two decimals and thousands split by spaces: "1 234.50". */
function fixed2(value: number) {
  const [whole, part] = Math.abs(value).toFixed(2).split(".");
  const sign = value < 0 && Number(`${whole}.${part}`) !== 0 ? "-" : "";
  return `${sign}${grouped(whole!)}.${part}`;
}

export function formatNumberAs(value: number, format: NumberFormat) {
  if (!Number.isFinite(value)) return String(value);
  if (format === "percent") return `${fixed2(value * 100)}%`;
  if (format === "euro") return `${fixed2(value)} €`;
  return fixed2(value);
}
