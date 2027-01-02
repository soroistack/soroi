import { expect, it } from "vitest";
import { decodeCsv, readContacts } from "~/features/contacts/read-contacts";

it("reads an Excel file in the old Baltic encoding, and keeps who agreed apart", () => {
  const text =
    'E-post;Nimi;Sildid;Nõusolek\r\nmari@example.com;"T\xf5nis ""Tom""";pood;14.03.2026\r\nMARI@example.com;;kohvik;\r\nkati@example.com;Kati;;\r\nkati;Kati;;\r\n';
  const bytes = Uint8Array.from(text, (char) => char.charCodeAt(0));
  const read = (agreed: boolean) =>
    readContacts(decodeCsv(bytes.buffer), { agreed, tags: "2026" });
  expect(read(true)).toEqual({
    people: [
      {
        address: "mari@example.com",
        name: 'Tõnis "Tom"',
        tags: ["pood", "2026", "kohvik"],
        consentAt: new Date("2026-03-14"),
      },
      {
        address: "kati@example.com",
        name: "Kati",
        tags: ["2026"],
        consentAt: null,
      },
    ],
    skipped: [{ name: "kati", reason: "Not an e-mail address" }],
  });
});
