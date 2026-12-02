import type { StoredAlert } from "~/features/vulnerabilities/server/patches";
import { describe, expect, it } from "vitest";
import { registeredTools } from "~/features/mcp/server/tool-registry";
import {
  aiPromptFor,
  PROMPT_TOOLS,
} from "~/features/vulnerabilities/server/ai-prompt";
import { fixTabsFor } from "~/features/vulnerabilities/server/fix-playbooks";
import { groupAlerts } from "~/features/vulnerabilities/server/patches";
import { formatPatchMessage } from "~/features/vulnerabilities/server/telegram";

const alert: StoredAlert = {
  watch: "PHP",
  kind: "cve",
  id: "CVE-2026-109619",
  title: "RCE via stale global state",
  severity: "critical",
  url: "https://www.cve.org/CVERecord?id=CVE-2026-109619",
  cves: ["CVE-2026-109619"],
  fix: "8.5.13",
  date: "2026-10-21T00:00:00Z",
  reported: "2026-07-10T00:00:00Z",
  addedAt: "2026-11-19T00:00:00Z",
};

describe("aiPromptFor", () => {
  it("names only tools that Soroi Deploy's MCP server has", () => {
    const names = new Set(registeredTools.map((t) => t.name));
    for (const tool of PROMPT_TOOLS) expect(names, tool).toContain(tool);
  });

  it("carries the CVEs, the fix and the Soroi Deploy tools, and says Soroi Deploy cannot run server commands", () => {
    const [patch] = groupAlerts([alert]);
    if (!patch) throw new Error("no patch");
    const prompt = aiPromptFor(patch, fixTabsFor(patch));
    expect(prompt).toContain("CVE-2026-109619");
    expect(prompt).toContain("Fixed in: 8.5.13");
    expect(prompt).toContain("`list_apps`");
    expect(prompt).toContain("Soroi Deploy cannot run commands on a server");
  });
});

describe("formatPatchMessage", () => {
  it("leads with the product and links to the patch on the page", () => {
    const [patch] = groupAlerts([alert]);
    if (!patch) throw new Error("no patch");
    const text = formatPatchMessage(
      patch,
      "2026-11-17T14:30:51Z",
      "https://dokkr.dev/vulnerabilities?patch=CVE-2026-109619",
    );
    expect(text.split("\n")[0]).toBe("🔴 <b>PHP</b> · critical");
    expect(text).toContain("Reported 10 Jul 2026. Fix released 17 Nov 2026.");
    expect(text).toContain(
      'href="https://dokkr.dev/vulnerabilities?patch=CVE-2026-109619"',
    );
  });
});
