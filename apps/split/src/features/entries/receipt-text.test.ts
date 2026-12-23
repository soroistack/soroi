import { describe, expect, it } from "vitest";
import { parseLineAmount, readReceipt } from "~/features/entries/receipt-text";

// The samples are made up after the look of real orders.
const read = (text: string, currency = "EUR") => {
  const { lines, ...rest } = readReceipt(text, currency);
  return {
    ...rest,
    lines: lines.map((row) => [row.quantity, row.name, row.amount]),
    sum: lines.reduce((all, row) => all + row.amount, 0),
  };
};

describe("readReceipt", () => {
  it("reads a Wolt order in English", () => {
    const receipt = read(`
Your order from Kohvik Sesoon
Order ID 65f1c2
Delivered 21.12.2026 18.45

2 x Margherita €17.80
+ Extra cheese
1 x Coca-Cola Zero 0.5 l €2.90
Subtotal €20.70
Delivery (2.3 km) €1.99
Service fee €0.99
Discount -€3.00
Total (incl. VAT) €20.68
VAT 24% €4.00
Visa •••• 1234 €20.68`);
    expect(receipt).toEqual({
      title: "Kohvik Sesoon",
      lines: [
        [2, "Margherita", 1780],
        [1, "Coca-Cola Zero 0.5 l", 290],
        [1, "Delivery (2.3 km)", 199],
        [1, "Service fee", 99],
        [1, "Discount", -300],
      ],
      total: 2068,
      sum: 2068,
      otherCurrency: null,
    });
  });

  it("reads a Bolt Food page in Estonian with names above the prices", () => {
    const receipt = read(`
Tellimuse andmed
Burger Kitchen
2×
Juustuburger
15,80 €
Ilma sibulata
1×
Friikartulid
3,50 €
Tooted
19,30 €
Kohaletoimetamine
1,99 €
Teenustasu
0,79 €
Sooduskood TERE
−5,00 €
Kokku
17,08 €`);
    expect(receipt).toMatchObject({
      title: "Burger Kitchen",
      lines: [
        [2, "Juustuburger", 1580],
        [1, "Friikartulid", 350],
        [1, "Kohaletoimetamine", 199],
        [1, "Teenustasu", 79],
        [1, "Sooduskood TERE", -500],
      ],
      total: 1708,
      sum: 1708,
    });
  });

  it("reads a shop receipt without currency signs", () => {
    const receipt = read(`
SELVER AS
Pärnu mnt 238, Tallinn
Reg nr 10379733
22.12.2026 12.30
PIIM 2,5% 1L
  2 tk x 0,89        1,78 A
SÄÄSTU LEIB 500g     1,29 A
BANAAN
  0,456 kg x 1,99 €/kg  0,91 A
SAKU ORIGINAAL 6x0,33L  5,99 A
Pant                 0,60
Kliendikaardi soodustus  -0,40
KOKKU EUR           10,17
sh KM 24%            1,85
A 24%   7,72  1,85   9,57
Pangakaart          10,17`);
    expect(receipt).toMatchObject({
      title: "SELVER AS",
      lines: [
        [2, "PIIM 2,5% 1L", 178],
        [1, "SÄÄSTU LEIB 500g", 129],
        [1, "BANAAN", 91],
        [1, "SAKU ORIGINAAL 6x0,33L", 599],
        [1, "Pant", 60],
        [1, "Kliendikaardi soodustus", -40],
      ],
      total: 1017,
      sum: 1017,
    });
  });

  it("uses the total to tell a price per piece from a price for all", () => {
    const text = "2 x Pizza 8,90 €\nCola 2,00 €\nKokku ";
    expect(read(`${text}19,80 €`).lines[0]).toEqual([2, "Pizza", 1780]);
    expect(read(`${text}10,90 €`).lines[0]).toEqual([2, "Pizza", 890]);
  });

  it("adds tax only when the total needs it", () => {
    expect(read("Burger $10.00\nTax $0.80\nTotal $10.80", "USD").sum).toBe(
      1080,
    );
    expect(read("Burger €10.00\nTax €0.80\nTotal €10.00").sum).toBe(1000);
  });

  it("keeps a total that the lines do not add up to", () => {
    expect(read("Supp 5,50\nKokku 8,00")).toMatchObject({
      sum: 550,
      total: 800,
    });
  });

  it.each([
    ["Pizza - 9,50 €", 950],
    ["Tagastus -9,50 €", -950],
    ["Pilet 24.12.2026 15 €", 1500],
    ["Sülearvuti 1 234,56 €", 123456],
    ["TV €1,234.56", 123456],
    ["Pasta 8,90 € x 2", 1780],
    ["Leib....1,29", 129],
    ["Pizza\n9,50 €\n7,60 €\nKokku 7,60 €", 760],
    ["Bensiin 95 40,00 l x 1,739 €/l", 6956],
    ["Kurk 0,145 kg x 1,00 €/kg", 15],
    ["Kiirnuudlid 0,456 €", 46],
  ])("reads the price in %s", (text, amount) => {
    expect(read(text).sum).toBe(amount);
  });

  it.each([
    ["Lunch £12.50", "EUR", "GBP"],
    ["Total $12.50", "EUR", "$"],
    ["Kaffe 45 kr", "EUR", "kr"],
    ["Total $12.50", "CAD", null],
    ["Kaffe 45 kr", "SEK", null],
    ["Lunch 12,50 €", "EUR", null],
  ])(
    "names another currency than the group's: %s in %s",
    (text, cur, other) => {
      expect(read(text, cur).otherCurrency).toBe(other);
    },
  );

  it("takes the change off the cash that was paid", () => {
    const items = "Kohv 3,50\nKook 4,00\n";
    const total = (text: string) => read(items + text).total;
    expect(total("Kokku 7,50\nMakstud 10,00\nTagasi 2,50")).toBe(750);
    expect(total("Paid 10.00\nChange 2.50")).toBe(750);
    expect(total("Kokku 7,50\nSularaha 10,00\nTagasi 2,50")).toBe(750);
  });

  it("reads a very long line without freezing the page", () => {
    const start = performance.now();
    const dots = `Leib ${". ".repeat(20_000)}x 5,00`;
    const digits = `1${" 234".repeat(12_000)}`;
    expect(read(`${dots}\n${digits}\nPiim 1,00`).sum).toBe(100);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("reads a typed line amount below zero", () => {
    expect(parseLineAmount("-3,00", "EUR")).toBe(-300);
    expect(parseLineAmount("- 3", "EUR")).toBe(-300);
    expect(parseLineAmount("abc", "EUR")).toBeNull();
  });

  it("finds nothing in text without prices", () => {
    expect(read("Tere! Kell 18:45 kesklinnas, 3 inimest.")).toMatchObject({
      lines: [],
      total: null,
    });
  });
});
