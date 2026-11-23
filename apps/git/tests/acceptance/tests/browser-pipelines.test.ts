import { beforeAll, describe, expect as vexpect, test } from "vitest";
import { expectStatus } from "../harness/api";
import { expect, useBrowser } from "../harness/browser";
import { pushedRepo } from "../harness/git";
import { protocolRunner, type ProtocolRunner } from "../harness/runner";
import { useServer, type User } from "../harness/server";
import { waitFor } from "../harness/wait";

const server = useServer();
const browsing = useBrowser(server);

let alice: User;
let runner: ProtocolRunner;
let full = "";
let sha = "";

beforeAll(async () => {
  alice = await server.newUser("alice");
  runner = await protocolRunner(server, alice, "ui-runner");
  const r = await pushedRepo(server, alice, "ci", { ".plaingit-ci.yml": "build:\n  stage: build\n  script: make\ntest:\n  stage: test\n  script: make test\n" });
  full = r.repo.fullName;
  sha = r.sha;
  await waitFor(async () => (await alice.api.get(`/api/v1/repos/${full}/pipelines`)).json?.length === 1, { what: "the first pipeline" });
});

describe("pipelines pages", () => {
  test("the list links to a pipeline, and a job page follows the log live", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}/pipelines`);
    await page.getByRole("main").getByRole("link", { name: /#1 main/ }).click();
    await page.waitForURL(`${server.url}/${full}/pipelines/1`);
    await expect(page.getByRole("heading", { name: /Pipeline #1/ })).toContainText("Pending");

    const job = await runner.next();
    expectStatus(await runner.log(job, "$ make\ncompiling step one\n"), 200);
    await page.goto(`/${full}/jobs/${job.id}`);
    await expect(page.getByRole("heading", { name: /^build/ })).toContainText("Running");
    await expect(page.getByRole("main")).toContainText("compiling step one");

    // New output shows up without a reload.
    expectStatus(await runner.log(job, "compiling step two\n"), 200);
    await expect(page.getByRole("main")).toContainText("compiling step two", { timeout: 15_000 });
    expectStatus(await runner.finish(job, "success"), 200);
    await expect(page.getByRole("heading", { name: /^build/ })).toContainText("Passed", { timeout: 15_000 });

    await page.goto(`/${full}/pipelines/1`);
    await expect(page.getByRole("main").getByRole("link", { name: /^build/ })).toContainText("Passed");
    await expect(page.getByRole("main").getByRole("link", { name: /^test/ })).toContainText("Pending");
  });

  test("checks show on the commit page", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}/commit/${sha}`);
    const main = page.getByRole("main");
    await expect(main.getByRole("listitem").filter({ hasText: "ci/build" })).toContainText("Passed");
    await expect(main.getByRole("listitem").filter({ hasText: "ci/test" })).toBeVisible();
  });

  test("run a pipeline from the list, cancel it, and run it again", async () => {
    const page = await browsing.page(alice);
    await page.goto(`/${full}/pipelines`);
    await page.getByRole("combobox", { name: "Branch" }).selectOption("main");
    await page.getByRole("button", { name: "Run pipeline" }).click();
    await page.waitForURL(`${server.url}/${full}/pipelines/2`);
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("heading", { name: /Pipeline #2/ })).toContainText("Canceled");
    vexpect(expectStatus(await alice.api.get(`/api/v1/repos/${full}/pipelines/2`), 200).state).toBe("canceled");

    await page.getByRole("button", { name: "Run again" }).click();
    await page.waitForURL(`${server.url}/${full}/pipelines/3`);
    vexpect(expectStatus(await alice.api.get(`/api/v1/repos/${full}/pipelines/3`), 200).sha).toBe(sha);
    expectStatus(await alice.api.post(`/api/v1/repos/${full}/pipelines/3/cancel`, {}), 200);
  });

  test("a broken pipeline file shows its error", async () => {
    const r = await pushedRepo(server, alice, "broken", { ".plaingit-ci.yml": "test:\n  stage: nope\n  script: echo\n" });
    // Pipeline numbers count across the whole instance.
    const p = await waitFor(async () => (await alice.api.get(`/api/v1/repos/${r.repo.fullName}/pipelines`)).json?.[0], { what: "the pipeline" });
    const page = await browsing.page(alice);
    await page.goto(`/${r.repo.fullName}/pipelines`);
    await page.getByRole("main").getByRole("link", { name: new RegExp(`#${p.id} main`) }).click();
    await expect(page.getByText("The pipeline file has an error, so no job ran.")).toBeVisible();
    await expect(page.getByRole("main")).toContainText('uses stage "nope"');
    await expect(page.getByRole("heading", { name: new RegExp(`Pipeline #${p.id}`) })).toContainText("Failed");
  });
});
