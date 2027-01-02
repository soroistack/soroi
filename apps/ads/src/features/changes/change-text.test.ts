import { expect, it } from "vitest";
import { changeText } from "~/features/changes/change-text";

it("shows the exact amount a person approves", () => {
  expect(
    changeText(
      { kind: "budget", dailyBudget: 100_010 },
      { kind: "budget", dailyBudget: 100_049 },
      "EUR",
    ),
  ).toBe("Daily budget €1,000.10 → €1,000.49");
});
