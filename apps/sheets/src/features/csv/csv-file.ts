import { guessSeparator, parseDelimited } from "~/features/csv/delimited";

export type ImportedTab = {
  name: string;
  cells: { row: number; col: number; input: string }[];
};

// A CSV file as a tab named after the file. Empty fields make no cells.
export async function readCsvFile(file: File): Promise<ImportedTab> {
  const text = await file.text();
  const rows = parseDelimited(text.replace(/^﻿/, ""), guessSeparator(text));
  const cells = rows.flatMap((line, row) =>
    line.flatMap((input, col) => (input === "" ? [] : [{ row, col, input }])),
  );
  return {
    name: file.name.replace(/\.(csv|tsv|txt)$/i, "").slice(0, 80) || "Imported",
    cells,
  };
}

export function downloadText(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
