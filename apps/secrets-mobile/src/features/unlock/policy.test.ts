import { describe, expect, it } from "vitest";
import { PASSWORD_EVERY_MS, passwordReason } from "~/features/unlock/policy";

const day = 24 * 60 * 60 * 1000;
const record = { passwordAt: 1_000_000_000_000, bootTime: 999_000_000_000 };

describe("passwordReason", () => {
  it("lets biometrics open within 14 days without a restart", () => {
    expect(
      passwordReason(
        record,
        {
          time: record.passwordAt + 13 * day,
          bootTime: record.bootTime + 2000,
        },
        true,
      ),
    ).toBeNull();
  });
  it("asks after 14 days, a restart, or with biometrics off", () => {
    expect(
      passwordReason(
        record,
        {
          time: record.passwordAt + PASSWORD_EVERY_MS + 1,
          bootTime: record.bootTime,
        },
        true,
      ),
    ).toBe("expired");
    expect(
      passwordReason(
        record,
        {
          time: record.passwordAt + day,
          bootTime: record.passwordAt + day - 5000,
        },
        true,
      ),
    ).toBe("restart");
    expect(
      passwordReason(
        record,
        { time: record.passwordAt + day, bootTime: 0 },
        true,
      ),
    ).toBe("restart");
    expect(
      passwordReason(
        record,
        { time: record.passwordAt + day, bootTime: record.bootTime },
        false,
      ),
    ).toBe("biometrics-off");
    expect(passwordReason(null, { time: 0, bootTime: 0 }, true)).toBe("first");
    expect(
      passwordReason(
        record,
        { time: record.passwordAt - day, bootTime: record.bootTime },
        true,
      ),
    ).toBe("expired");
  });
});
