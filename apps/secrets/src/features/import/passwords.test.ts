import type { DecryptedItem } from "~/features/items/items-client";
import { otpField } from "@soroi/secrets-crypto";
import { describe, expect, it } from "vitest";
import { planPasswords } from "~/features/import/plan-passwords";
import { readPasswordsCsv } from "~/features/import/read-passwords-csv";
import { primaryValue } from "~/features/items/item-kinds";

const chrome = (password: string) => `name,url,username,password,note
pood.example.test,https://pood.example.test/login,mari.kask,${password},
`;

const saved = (
  data: DecryptedItem["data"],
  deletedAt: Date | null = null,
): DecryptedItem => ({
  row: { id: "item-1", version: 3, deletedAt } as DecryptedItem["row"],
  data,
});

describe("readPasswordsCsv", () => {
  it("reads a Bitwarden export with a login, a code, custom fields and a note", () => {
    const { rows, notes } =
      readPasswordsCsv(`folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp
Töö,1,login,Laohaldur,"Rida 1
Rida 2",PIN: 0042,0,"https://ladu.example.test,https://m.ladu.example.test",jaan," a,b""c ",JBSWY3DPEHPK3PXP
,,note,Väravakood,1470#,,0,,,,
`);
    const [login, note] = rows.map((row) => row.data);
    expect(login).toMatchObject({
      kind: "login",
      name: "Laohaldur",
      urls: ["https://ladu.example.test", "https://m.ladu.example.test"],
      username: "jaan",
      notes: "Rida 1\nRida 2\n\nPIN: 0042",
      tags: ["Töö"],
    });
    expect(primaryValue(login!)).toBe(' a,b"c ');
    expect(otpField(login!)?.value).toContain("otpauth://totp/");
    expect(note).toMatchObject({ kind: "note", name: "Väravakood", notes: "" });
    expect(primaryValue(note!)).toBe("1470#");
    expect(notes).toEqual([]);
  });

  it("reads 1Password, LastPass and Firefox columns", () => {
    const one = readPasswordsCsv(
      "Title,Url,Username,Password,OTPAuth,Favorite,Archived,Tags,Notes\nPank,pank.example.test,mari,p1,,false,false,kodu;raha,\n",
    ).rows[0]!.data;
    expect(one).toMatchObject({
      urls: ["https://pank.example.test"],
      tags: ["kodu", "raha"],
    });
    const last = readPasswordsCsv(
      "url,username,password,totp,extra,name,grouping,fav\nhttp://sn,,,,Seifi kood 17-3,Seif,Kodu,0\n",
    ).rows[0]!.data;
    expect(last).toMatchObject({ kind: "note", name: "Seif", urls: [] });
    const fox = readPasswordsCsv(
      "url,username,password,httpRealm,formActionOrigin,guid,timeCreated,timeLastUsed,timePasswordChanged\nhttps://foorum.example.test,mari,p2,,,{0f1e},1,2,3\n",
    ).rows[0]!;
    expect(fox.importId).toBe("{0f1e}");
    expect(fox.data.name).toBe("foorum.example.test");
  });

  it("never makes a link that runs code, and says what stays out", () => {
    const file = readPasswordsCsv(
      "name,url,username,password,totp,shoe size\nA,javascript:alert(1),mari,p,steam://x,42\nTühi,https://b.example.test,,,,\n",
    );
    expect(file.rows[0]!.data.urls).toEqual([]);
    expect(file.rows[0]!.data.notes).toBe("Website: javascript:alert(1)");
    expect(file.notes).toEqual([
      "1 2FA code could not be read. Those logins come in without it.",
      "Stays out: shoe size.",
    ]);
    expect(file.skipped.map((item) => item.name)).toEqual(["Tühi"]);
  });

  it("refuses a file with a lost quote, which would put passwords into a note", () => {
    const read = () =>
      readPasswordsCsv(
        'name,username,password,notes\nA,mari,p1,"Kodu\nB,jaan,hunter2,"Töö"\n',
      );
    expect(read).toThrow(/^The file is damaged: a quote in row 2 is out of/);
    expect(read).not.toThrow(/hunter2|jaan|Kodu/);
  });

  it("refuses a file without passwords and shows no value of it", () => {
    expect(() => readPasswordsCsv("hunter2,x\n1,2\n")).toThrow(
      /^This file has no password column\. Choose/,
    );
  });
});

describe("planPasswords", () => {
  const plan = (csv: string, items: DecryptedItem[]) =>
    planPasswords(readPasswordsCsv(csv), items);
  const first = async () =>
    (await plan(chrome("vana-parool"), [])).changes[0]!.data;

  it("updates the password of an item that came in before", async () => {
    const before = await first();
    const { changes, created } = await plan(chrome("uus-parool"), [
      saved(before),
    ]);
    expect(created).toBe(0);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ itemId: "item-1", baseVersion: 3 });
    expect(primaryValue(changes[0]!.data)).toBe("uus-parool");
  });

  it("writes nothing for the same file again", async () => {
    const again = await plan(chrome("vana-parool"), [saved(await first())]);
    expect(again).toMatchObject({ changes: [], same: 1, skipped: [] });
  });

  it("keeps an item changed or deleted here", async () => {
    const data = await first();
    const changed = { ...data, notes: "PIN on seifis" };
    const edited = await plan(chrome("uus-parool"), [saved(changed)]);
    expect(edited.changes).toEqual([]);
    expect(edited.skipped[0]!.reason).toContain("changed here");
    const trashed = await plan(chrome("uus-parool"), [saved(data, new Date())]);
    expect(trashed.changes).toEqual([]);
    expect(trashed.skipped[0]!.reason).toContain("trash");
  });
});
