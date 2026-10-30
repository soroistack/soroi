import { describe, expect, it } from "vitest";

import { runProcess } from "./run-process";

describe("runProcess", () => {
  it("streams output lines as they arrive, the last one without a newline too", async () => {
    const lines: string[] = [];
    const result = await runProcess(
      process.execPath,
      [
        "-e",
        "process.stdout.write('one\\ntw'); setTimeout(() => process.stdout.write('o\\nthree'), 20)",
      ],
      { onLine: (line) => lines.push(line) },
    );
    expect(result.code).toBe(0);
    expect(lines).toEqual(["one", "two", "three"]);
    expect(result.stdout).toBe("one\ntwo\nthree");
  });
});
