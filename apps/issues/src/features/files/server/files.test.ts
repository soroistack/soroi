import { randomUUID } from "node:crypto";
import { signInAs } from "@soroi/auth/testing";
import { afterAll, describe, expect, it } from "vitest";
import { auth } from "~/features/accounts/server/auth";
import { MAX_FILE_BYTES } from "~/features/files/file-limits";
import { serveFile } from "~/features/files/server/serve";
import { uploadFile } from "~/features/files/server/upload";
import { pool } from "~/platform/db";

afterAll(async () => {
  await pool.end();
});

async function member() {
  const session = await signInAs(auth, `${randomUUID()}@soroi.test`);
  const created = await auth
    .withRequest(session.request("/", { method: "POST" }))
    .workspaces.create({ name: "Tiskre" });
  expect(created.ok).toBe(true);
  return session;
}

type Session = Awaited<ReturnType<typeof member>>;

function upload(session: Session, content: string, type: string) {
  const body = new FormData();
  body.set("file", new File([content], "shot", { type }));
  return uploadFile(session.request("/api/files", { method: "POST", body }));
}

describe("issue images", () => {
  it("shows an image to its workspace only", async () => {
    const [mari, jaan] = [await member(), await member()];
    const { url } = (await (
      await upload(mari, "pixels", "image/png")
    ).json()) as {
      url: string;
    };
    const id = url.replace("/files/", "");

    const own = await serveFile(mari.request(url), id);
    expect(own.headers.get("content-type")).toBe("image/png");
    expect(own.headers.get("x-content-type-options")).toBe("nosniff");
    expect(own.headers.get("cache-control")).toContain("private");
    expect(await own.text()).toBe("pixels");

    expect((await serveFile(jaan.request(url), id)).status).toBe(404);
    const signedOut = new Request(mari.request(url).url);
    expect((await serveFile(signedOut, id)).status).toBe(404);
  });

  it("refuses other file types, big images and signed-out uploads", async () => {
    const mari = await member();
    expect((await upload(mari, "<svg/>", "image/svg+xml")).status).toBe(415);
    const big = "x".repeat(MAX_FILE_BYTES + 1);
    expect((await upload(mari, big, "image/png")).status).toBe(413);
    const signedOut = new Request(mari.request("/api/files").url, {
      method: "POST",
    });
    expect((await uploadFile(signedOut)).status).toBe(401);
  });
});
