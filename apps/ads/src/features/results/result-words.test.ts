import { describe, expect, it } from "vitest";
import { resultWords } from "~/features/results/result-words";

describe("result words", () => {
  it("makes the plural and the capitals", () => {
    expect(resultWords("booking")).toEqual({
      one: "booking",
      many: "bookings",
      One: "Booking",
      Many: "Bookings",
    });
    expect(resultWords("inquiry").many).toBe("inquiries");
    expect(resultWords("purchase").many).toBe("purchases");
    expect(resultWords("day").many).toBe("days");
  });
});
