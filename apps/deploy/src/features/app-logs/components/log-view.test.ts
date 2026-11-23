import type { LogLineData } from "~/features/app-logs/components/log-view";
import { describe, expect, it } from "vitest";
import {
  appendLive,
  mergeLines,
  structuredText,
  viewRows,
} from "~/features/app-logs/components/log-view";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

function line(id: number, overrides: Partial<LogLineData> = {}): LogLineData {
  return {
    id,
    deploymentId: A,
    at: `2026-11-23T12:00:${String(id % 60).padStart(2, "0")}.000Z`,
    stream: "stdout",
    level: null,
    text: `line ${id}`,
    ...overrides,
  };
}

describe("mergeLines", () => {
  it("puts history oldest first, then live lines, without repeats", () => {
    const pages = [
      { lines: [line(4), line(3)] },
      { lines: [line(2), line(1)] },
    ];
    expect(mergeLines(pages, [line(4), line(5)]).map((l) => l.id)).toEqual([
      1, 2, 3, 4, 5,
    ]);
  });
});

describe("appendLive", () => {
  it("keeps only newer lines and the newest few", () => {
    const current = [line(1), line(2)];
    expect(appendLive(current, [line(2)])).toBe(current);
    expect(appendLive(current, [line(3), line(4)], 3).map((l) => l.id)).toEqual(
      [2, 3, 4],
    );
  });
});

describe("viewRows", () => {
  it("adds day and version rows and strips colors", () => {
    const versions = new Map([
      [B, { id: B, commitSha: "abc", createdAt: "2026-11-24T00:00:00.000Z" }],
    ]);
    const rows = viewRows(
      [
        line(1, { at: "2026-11-23T23:59:59.000Z" }),
        line(2, { at: "2026-11-24T00:00:01.000Z", deploymentId: B }),
        line(3, {
          at: "2026-11-24T00:00:02.000Z",
          deploymentId: B,
          text: "\u001b[31mboom\u001b[39m",
        }),
      ],
      versions,
    );
    expect(rows.map((row) => row.kind)).toEqual([
      "day",
      "line",
      "day",
      "version",
      "line",
      "line",
    ]);
    const version = rows[3];
    expect(version?.kind === "version" && version.version?.commitSha).toBe(
      "abc",
    );
    const last = rows[5];
    expect(last?.kind === "line" && [last.text, last.tone]).toEqual([
      "boom",
      "danger",
    ]);
  });
});

describe("structuredText", () => {
  it("puts a JSON line's message first and the other fields after it", () => {
    expect(
      structuredText(
        '{"level":30,"time":1,"pid":1,"msg":"request completed","req":{"url":"/cart"},"res":{"statusCode":200}}',
      ),
    ).toEqual({
      text: "request completed",
      fields: "req.url=/cart res.statusCode=200",
    });
  });

  it("leaves other text alone", () => {
    expect(structuredText("plain line")).toEqual({
      text: "plain line",
      fields: null,
    });
    expect(structuredText('{"no":"message"}')).toEqual({
      text: '{"no":"message"}',
      fields: null,
    });
  });
});
