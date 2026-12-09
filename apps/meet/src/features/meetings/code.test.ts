import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  CODE_PATTERN,
  codeFromInput,
  newMeetingCode,
} from "~/features/meetings/code";

describe("meeting codes", () => {
  it("makes codes in the link format", () => {
    for (let i = 0; i < 200; i++) {
      const code = newMeetingCode((count) => randomBytes(count));
      expect(code).toMatch(CODE_PATTERN);
      expect(code).not.toContain("l");
    }
  });

  it("skips bytes over 249, so every letter is equally likely", () => {
    const bytes = [255, 250, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const code = newMeetingCode(() => Uint8Array.from(bytes));
    expect(code).toBe("abc-defg-hij");
  });

  it("reads a code from a code, a link or loose text", () => {
    expect(codeFromInput("kfw-qmzt-hra")).toBe("kfw-qmzt-hra");
    expect(codeFromInput(" KFW-QMZT-HRA ")).toBe("kfw-qmzt-hra");
    expect(codeFromInput("https://meet.soroi.dev/kfw-qmzt-hra")).toBe(
      "kfw-qmzt-hra",
    );
    expect(codeFromInput("https://meet.soroi.dev/kfw-qmzt-hra?x=1")).toBe(
      "kfw-qmzt-hra",
    );
    expect(codeFromInput("kfwqmzthra")).toBe("kfw-qmzt-hra");
    expect(codeFromInput("hello")).toBeNull();
    expect(codeFromInput("")).toBeNull();
  });
});
