import { describe, expect, it } from "vitest";

import { runPipe, runProcess } from "./run-process";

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

describe("runPipe", () => {
  it("streams the producer into the consumer and hands fd 3 a secret", async () => {
    const result = await runPipe(
      { command: "head", args: ["-c", "3000000", "/dev/zero"] },
      {
        command: "sh",
        args: ["-c", 'read secret <&3; echo "$secret"; wc -c'],
        secretFd3: "s3cret\n",
      },
    );
    expect(result.producer.code).toBe(0);
    expect(result.consumer.code).toBe(0);
    expect(
      result.consumer.stdout.split("\n").map((line) => line.trim()),
    ).toEqual(["s3cret", "3000000", ""]);
  });

  it("reports each side's own exit code", async () => {
    const result = await runPipe(
      { command: "sh", args: ["-c", "echo oops >&2; exit 2"] },
      { command: "cat", args: [] },
    );
    expect(result.producer).toMatchObject({ code: 2, stderr: "oops\n" });
    expect(result.consumer.code).toBe(0);
  });
});
