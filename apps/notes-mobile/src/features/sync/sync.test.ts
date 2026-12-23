import type { DocNode } from "~/features/doc/doc";
import type { Remote, RemotePage } from "~/features/sync/api";
import type { LocalPage, SyncStore } from "~/features/sync/sync";
import { describe, expect, it } from "vitest";
import { apiError } from "~/features/sync/api";
import { runSync } from "~/features/sync/sync";

function memoryStore(): SyncStore & { all: LocalPage[] } {
  const all: LocalPage[] = [];
  const deleted: string[] = [];
  const uploads = new Map<string, string>();
  let n = 0;
  return {
    all,
    pages: async () => all.map((p) => ({ ...p })),
    page: async (id) => all.find((p) => p.id === id) ?? null,
    deleted: async () => [...deleted],
    addDeleted: async (rid) => void deleted.push(rid),
    forgetDeleted: async (rid) => void deleted.splice(deleted.indexOf(rid), 1),
    insert: async (page) => void all.push({ ...page }),
    patch: async (id, fields) =>
      void Object.assign(all.find((p) => p.id === id) ?? {}, fields),
    markSaved: async (id, remoteAt, version) => {
      const p = all.find((x) => x.id === id);
      if (!p) return;
      p.remoteAt = remoteAt;
      if (p.version === version) p.dirty = false;
    },
    drop: async (id) =>
      void all.splice(
        all.findIndex((p) => p.id === id),
        1,
      ),
    uploads: async () => new Map(uploads),
    addUpload: async (l, r) => void uploads.set(l, r),
    imageFile: async (local) => ({
      uri: `file:///${local}`,
      mime: "image/png",
      name: local.slice(6),
    }),
    newId: () => `local-${++n}`,
  };
}

function fakeServer(): Remote & {
  pages: Map<string, RemotePage>;
  webEdit(id: string, title: string): void;
} {
  const pages = new Map<string, RemotePage>();
  let tick = 0;
  let ids = 0;
  const at = () => `2026-12-03T10:00:${String(++tick).padStart(2, "0")}.000Z`;
  return {
    pages,
    webEdit(id, title) {
      const p = pages.get(id);
      if (p) pages.set(id, { ...p, title, updatedAt: at() });
    },
    list: async () =>
      [...pages.values()].map(({ id, title, updatedAt }) => ({
        id,
        title,
        updatedAt,
      })),
    get: async (id) => {
      const p = pages.get(id);
      if (!p) throw apiError("server", "Page not found.");
      return structuredClone(p);
    },
    create: async (title) => {
      const id = `srv-${++ids}`;
      const page = {
        id,
        title,
        updatedAt: at(),
        doc: { type: "doc", content: [] },
        shareId: null,
        plan: null,
      };
      pages.set(id, page);
      return { id, title, updatedAt: page.updatedAt };
    },
    update: async (id, title, doc) => {
      const p = pages.get(id);
      if (!p) throw apiError("server", "Page not found.");
      if (title.includes("too long"))
        throw apiError("server", "The page is too long.");
      const next = { ...p, title, doc: structuredClone(doc), updatedAt: at() };
      pages.set(id, next);
      return { id, title, updatedAt: next.updatedAt };
    },
    setPlan: async (id, plan) => {
      const p = pages.get(id);
      if (!p) throw apiError("server", "Page not found.");
      pages.set(id, { ...p, plan: structuredClone(plan), updatedAt: at() });
    },
    remove: async (id) => void pages.delete(id),
    upload: async (file) => `/files/${file.name}`,
  };
}

const local = (
  id: string,
  title: string,
  doc: DocNode = { type: "doc", content: [] },
): LocalPage => ({
  id,
  title,
  doc,
  updatedAt: "2026-12-03T09:00:00.000Z",
  shareId: null,
  remoteId: null,
  remoteAt: null,
  dirty: true,
  version: 1,
  plan: null,
});

const linkTo = (id: string, src?: string): DocNode => ({
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "pageLink", attrs: { id } }] },
    ...(src ? [{ type: "image", attrs: { src } }] : []),
  ],
});

const meeting = {
  when: {
    date: "2026-12-08",
    time: "10:00",
    endDate: null,
    endTime: null,
    remind: 10,
  },
  done: false,
};

describe("sync", () => {
  it("sends the plan up and brings Calendar's change down", async () => {
    const store = memoryStore();
    const server = fakeServer();
    await store.insert({ ...local("a", "Dentist"), plan: meeting });
    await runSync(store, server);
    const a = store.all[0]!;
    const remote = server.pages.get(a.remoteId!)!;
    expect(remote.plan).toEqual(meeting);
    // The update after setPlan gives the newest time, so the next sync downloads nothing.
    expect(a.remoteAt).toBe(remote.updatedAt);
    expect(a.dirty).toBe(false);

    server.pages.set(a.remoteId!, {
      ...remote,
      plan: { ...meeting, done: true },
      updatedAt: "2026-12-03T11:00:00.000Z",
    });
    await runSync(store, server);
    expect(store.all[0]!.plan?.done).toBe(true);
  });

  it("pushes new pages with links and images in server terms", async () => {
    const store = memoryStore();
    const server = fakeServer();
    await store.insert(local("a", "Roadmap"));
    await store.insert(local("b", "Ideas", linkTo("a", "local:cat.png")));
    const out = await runSync(store, server);
    expect(out).toEqual({ changed: false, conflicts: 0, refused: [] });
    const a = store.all.find((p) => p.id === "a")!;
    const b = store.all.find((p) => p.id === "b")!;
    expect(server.pages.get(b.remoteId!)!.doc).toEqual(
      linkTo(a.remoteId!, "/files/cat.png"),
    );
    expect(store.all.every((p) => !p.dirty)).toBe(true);
    // The local doc keeps local ids and sources.
    expect(b.doc).toEqual(linkTo("a", "local:cat.png"));
  });

  it("pulls server pages and maps their links to local ids", async () => {
    const store = memoryStore();
    const server = fakeServer();
    await store.insert(local("a", "Roadmap"));
    await runSync(store, server);
    const a = store.all[0]!;
    const made = await server.create("From the web");
    await server.update(made.id, "From the web", linkTo(a.remoteId!));
    const out = await runSync(store, server);
    expect(out.changed).toBe(true);
    expect(store.all.find((p) => p.remoteId === made.id)!.doc).toEqual(
      linkTo("a"),
    );
  });

  it("keeps both sides of a conflict", async () => {
    const store = memoryStore();
    const server = fakeServer();
    await store.insert(local("a", "Plan"));
    await runSync(store, server);
    const rid = store.all[0]!.remoteId!;
    server.webEdit(rid, "Plan (web)");
    await store.patch("a", { title: "Plan (phone)", dirty: true });
    const out = await runSync(store, server);
    expect(out.conflicts).toBe(1);
    expect(store.all.map((p) => p.title).sort()).toEqual([
      "Plan (phone) (conflict copy)",
      "Plan (web)",
    ]);
    await runSync(store, server);
    expect([...server.pages.values()].map((p) => p.title).sort()).toEqual([
      "Plan (phone) (conflict copy)",
      "Plan (web)",
    ]);
  });

  it("sends deletes both ways", async () => {
    const store = memoryStore();
    const server = fakeServer();
    await store.insert(local("a", "Keep"));
    await store.insert(local("b", "Gone here"));
    await runSync(store, server);
    const [a, b] = store.all;
    await store.drop(b!.id);
    await store.addDeleted(b!.remoteId!);
    await server.remove(a!.remoteId!);
    await runSync(store, server);
    expect(store.all).toEqual([]);
    expect(server.pages.size).toBe(0);
    expect(await store.deleted()).toEqual([]);
  });

  it("brings back a page edited here and deleted on the server", async () => {
    const store = memoryStore();
    const server = fakeServer();
    await store.insert(local("a", "Mine"));
    await runSync(store, server);
    const old = store.all[0]!.remoteId!;
    await server.remove(old);
    await store.patch("a", { dirty: true });
    await runSync(store, server);
    expect(store.all[0]!.remoteId).not.toBe(old);
    expect([...server.pages.values()].map((p) => p.title)).toEqual(["Mine"]);
  });

  it("skips a refused page and keeps it dirty", async () => {
    const store = memoryStore();
    const server = fakeServer();
    await store.insert(local("a", "too long"));
    const out = await runSync(store, server);
    expect(out.refused).toEqual(["too long: The page is too long."]);
    expect(store.all[0]!.dirty).toBe(true);
  });

  it("stops on a sign-in error", async () => {
    const store = memoryStore();
    const server = fakeServer();
    server.list = async () => {
      throw apiError("unauthorized", "Sign in again.");
    };
    await expect(runSync(store, server)).rejects.toMatchObject({
      kind: "unauthorized",
    });
  });
});
