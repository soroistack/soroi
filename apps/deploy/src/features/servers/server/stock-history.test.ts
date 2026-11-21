import { describe, expect, it } from "vitest";
import {
  nextStockRecord,
  stockSpellChange,
} from "~/features/servers/server/stock-history";

const at = (minute: number) => new Date(Date.UTC(2026, 10, 20, 12, minute));

describe("nextStockRecord", () => {
  it("starts tracking out of stock with no last time", () => {
    expect(nextStockRecord(null, false, at(0))).toEqual({
      available: false,
      lastAvailableAt: null,
      lastAvailableSince: null,
      firstCheckedAt: at(0),
      checkedAt: at(0),
    });
  });

  it("keeps the start of a spell while the type stays in stock", () => {
    const first = nextStockRecord(null, false, at(0));
    const inStock = nextStockRecord(first, true, at(2));
    const still = nextStockRecord(inStock, true, at(4));
    expect(still.lastAvailableSince).toEqual(at(2));
    expect(still.lastAvailableAt).toEqual(at(4));
  });

  it("keeps the last spell once the type runs out", () => {
    let record = nextStockRecord(null, true, at(0));
    record = nextStockRecord(record, true, at(10));
    record = nextStockRecord(record, false, at(12));
    record = nextStockRecord(record, false, at(30));
    expect(record).toMatchObject({
      available: false,
      lastAvailableAt: at(10),
      lastAvailableSince: at(0),
      firstCheckedAt: at(0),
      checkedAt: at(30),
    });
  });

  it("starts a new spell when stock returns", () => {
    let record = nextStockRecord(null, true, at(0));
    record = nextStockRecord(record, false, at(2));
    record = nextStockRecord(record, true, at(40));
    expect(record.lastAvailableSince).toEqual(at(40));
    expect(record.lastAvailableAt).toEqual(at(40));
  });
});

describe("stockSpellChange", () => {
  it("opens a spell when stock appears and none is open", () => {
    expect(stockSpellChange(true, false)).toBe("open");
  });

  it("closes the open spell when stock runs out", () => {
    expect(stockSpellChange(false, true)).toBe("close");
  });

  it("changes nothing while the state holds", () => {
    expect(stockSpellChange(true, true)).toBeNull();
    expect(stockSpellChange(false, false)).toBeNull();
  });
});
