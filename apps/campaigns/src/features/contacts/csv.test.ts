import { expect, test } from "vitest";
import { decodeCsv, parseCsv } from "~/features/contacts/csv";

test("reads Excel's semicolons, quotes, line breaks and the old Baltic encoding", () => {
  const text =
    'E-post;Nimi\r\nmari@example.com;"T\xf5nis ""Tom""\nKask; Tartu"\r\n;\r\n';
  const bytes = Uint8Array.from(text, (char) => char.charCodeAt(0));
  expect(parseCsv(decodeCsv(bytes.buffer))).toEqual([
    ["E-post", "Nimi"],
    ["mari@example.com", 'Tõnis "Tom"\nKask; Tartu'],
  ]);
});
