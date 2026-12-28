import { randomUUID } from "node:crypto";
import { signInAs } from "@soroi/auth/testing";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { auth } from "~/features/accounts/server/auth";
import { MAX_FILE_BYTES } from "~/features/files/file-limits";
import { serveFile } from "~/features/files/server/serve";
import { copyFromFiles, uploadFile } from "~/features/files/server/upload";
import { pool } from "~/platform/db";

afterAll(async () => {
  await pool.end();
});

afterEach(() => {
  vi.unstubAllGlobals();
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

function upload(
  session: Session,
  content: string,
  type: string,
  name = "shot",
) {
  const body = new FormData();
  body.set("file", new File([content], name, { type }));
  return uploadFile(session.request("/api/files", { method: "POST", body }));
}

describe("issue files", () => {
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

  it("only downloads a file that is not an image, under its own name", async () => {
    const mari = await member();
    for (const type of ["text/html", "image/svg+xml", ""]) {
      const { url, name } = (await (
        await upload(mari, "<script>", type, "../leping (1).html")
      ).json()) as { url: string; name: string };
      expect(name).toBe("..leping (1).html");
      expect(url).toMatch(
        /^\/files\/[0-9a-f-]{36}\/\.\.leping%20%281%29\.html$/,
      );
      const own = await serveFile(mari.request(url), url.split("/")[2] ?? "");
      expect(own.headers.get("content-type")).toBe("application/octet-stream");
      expect(own.headers.get("content-disposition")).toBe("attachment");
    }
  });

  it("refuses big files and signed-out uploads", async () => {
    const mari = await member();
    const big = "x".repeat(MAX_FILE_BYTES + 1);
    expect((await upload(mari, big, "image/png")).status).toBe(413);
    const signedOut = new Request(mari.request("/api/files").url, {
      method: "POST",
    });
    expect((await uploadFile(signedOut)).status).toBe(401);
  });
});

describe("a copy from Soroi Files", () => {
  const fileId = randomUUID();

  // Stands in for Soroi Files: one file with this type and size.
  function files(type: string, size: number, status = 200) {
    const fetched = vi.fn<
      (url: string, init: RequestInit) => Promise<Response>
    >(() =>
      Promise.resolve(
        status === 200
          ? new Response("pixels", {
              headers: {
                "content-length": String(size),
                "x-file-name": "shot",
                "x-file-type": type,
              },
            })
          : Response.json({ message: "Not shared with you." }, { status }),
      ),
    );
    vi.stubGlobal("fetch", fetched);
    return fetched;
  }

  function copy(session: Session) {
    return copyFromFiles(
      session.request("/api/from-files", {
        method: "POST",
        headers: { cookie: "other=1" },
        body: JSON.stringify({ fileId }),
      }),
    );
  }

  it("asks Files as the person for the active workspace and stores a copy", async () => {
    const mari = await member();
    const fetched = files("image/png", 6);
    const { url } = (await (await copy(mari)).json()) as { url: string };
    const own = await serveFile(mari.request(url), url.replace("/files/", ""));
    expect(await own.text()).toBe("pixels");

    const current = await auth
      .withRequest(mari.request("/"))
      .workspaces.current();
    const [asked, init] = fetched.mock.calls[0] ?? [];
    expect(asked).toBe(
      `http://files.soroi.localhost:3225/api/attach/${fileId}?workspace=${current?.workspace.id}`,
    );
    expect(init?.headers).toEqual({ cookie: mari.cookie });
  });

  it("keeps the size limit and passes on a refusal", async () => {
    const mari = await member();
    files("application/pdf", MAX_FILE_BYTES + 1);
    expect((await copy(mari)).status).toBe(413);
    files("image/png", 6, 404);
    const refused = await copy(mari);
    expect(refused.status).toBe(404);
    expect(await refused.json()).toEqual({ message: "Not shared with you." });
  });
});
