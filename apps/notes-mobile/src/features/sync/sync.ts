import type { DocNode } from "~/features/doc/doc";
import type { PagePlan } from "~/features/plan/plan";
import type { ImageFile, Remote } from "~/features/sync/api";
import { docImages, mapRefs } from "~/features/doc/doc";
import { isApiError } from "~/features/sync/api";

// Two-way sync with Soroi, the same rules as the desktop app (soroi-desktop apps/soroi-notes/src/sync.rs):
// - The server picks page ids. A local page keeps its local id and stores the server id as `remoteId`.
// - Links and `local:` images are translated on the way up and down.
// - Edited on both sides: the server version wins and the local edit becomes a "(conflict copy)" page.

export type LocalPage = {
  id: string;
  title: string;
  doc: DocNode;
  updatedAt: string;
  shareId: string | null;
  remoteId: string | null;
  /** The server's updatedAt when this phone last saw the page. */
  remoteAt: string | null;
  /** Edited here since the last sync. */
  dirty: boolean;
  /** Goes up on every local edit, so a sync never clears an edit made during its own upload. */
  version: number;
  /** Date, reminder and task state. */
  plan: PagePlan | null;
};

export type SyncStore = {
  pages(): Promise<LocalPage[]>;
  page(id: string): Promise<LocalPage | null>;
  /** Server ids of pages deleted here and not yet on the server. */
  deleted(): Promise<string[]>;
  addDeleted(remoteId: string): Promise<void>;
  forgetDeleted(remoteId: string): Promise<void>;
  insert(page: LocalPage): Promise<void>;
  patch(
    id: string,
    fields: Partial<Omit<LocalPage, "id" | "version">>,
  ): Promise<void>;
  /** Stores the server time and clears `dirty` unless the page changed since `version`. */
  markSaved(id: string, remoteAt: string, version: number): Promise<void>;
  drop(id: string): Promise<void>;
  /** Local image sources (`local:<file>`) and their server sources. */
  uploads(): Promise<Map<string, string>>;
  addUpload(local: string, remote: string): Promise<void>;
  imageFile(local: string): Promise<ImageFile | null>;
  newId(): string;
};

export type Outcome = {
  /** Pages here changed, so the list needs a reload. */
  changed: boolean;
  /** Pages edited here and on the server. Each got a copy, so no edit is lost. */
  conflicts: number;
  /** Pages the server refused, like one that is too long. They stay here and retry next time. */
  refused: string[];
};

/** A refused page skips that page. Network and sign-in errors end the sync. */
async function step<T>(
  work: Promise<T>,
  out: Outcome,
  title: string,
): Promise<T | null> {
  try {
    return await work;
  } catch (error) {
    if (!isApiError(error, "server")) throw error;
    out.refused.push(`${title.trim() || "Untitled"}: ${error.message}`);
    return null;
  }
}

/** The doc as the server stores it: server page ids in links, server sources for images. */
function toServer(
  pages: LocalPage[],
  uploads: Map<string, string>,
  doc: DocNode,
) {
  const ids = new Map(
    pages.filter((p) => p.remoteId).map((p) => [p.id, p.remoteId as string]),
  );
  return mapRefs(
    doc,
    (id) => ids.get(id),
    (src) => uploads.get(src),
  );
}

/** The doc as this phone stores it. A link to a page not here yet keeps the server id, which becomes its local id. */
function fromServer(
  pages: LocalPage[],
  uploads: Map<string, string>,
  doc: DocNode,
) {
  const ids = new Map(
    pages.filter((p) => p.remoteId).map((p) => [p.remoteId as string, p.id]),
  );
  const locals = new Map(
    [...uploads].map(([local, remote]) => [remote, local]),
  );
  return mapRefs(
    doc,
    (id) => ids.get(id),
    (src) => locals.get(src),
  );
}

export async function runSync(
  store: SyncStore,
  remote: Remote,
): Promise<Outcome> {
  const out: Outcome = { changed: false, conflicts: 0, refused: [] };
  const onServer = new Map(
    (await remote.list()).map((s) => [s.id, s.updatedAt]),
  );

  // Pages deleted here.
  for (const rid of await store.deleted()) {
    if (onServer.has(rid)) {
      if (
        (await step(
          remote.remove(rid).then(() => true),
          out,
          "A deleted page",
        )) === null
      )
        continue;
      onServer.delete(rid);
    }
    await store.forgetDeleted(rid);
  }

  // Pages deleted on the server. A page edited here since goes back up as a new page.
  for (const p of await store.pages()) {
    if (!p.remoteId || onServer.has(p.remoteId)) continue;
    if (p.dirty) {
      await store.patch(p.id, {
        remoteId: null,
        remoteAt: null,
        shareId: null,
      });
    } else {
      await store.drop(p.id);
      out.changed = true;
    }
  }

  // New pages get a server id first, so every link in the pushed docs has a target.
  for (const p of (await store.pages()).filter((p) => !p.remoteId)) {
    const made = await step(remote.create(p.title), out, p.title);
    if (!made) continue;
    if (await store.page(p.id)) {
      await store.patch(p.id, {
        remoteId: made.id,
        remoteAt: made.updatedAt,
        dirty: true,
      });
    } else {
      // Deleted here during the call: delete it on the server next time.
      await store.addDeleted(made.id);
    }
    onServer.set(made.id, made.updatedAt);
  }

  // Edits made here.
  for (const p of (await store.pages()).filter((p) => p.dirty && p.remoteId)) {
    const rid = p.remoteId as string;
    if (onServer.get(rid) !== p.remoteAt) {
      await store.insert({
        id: store.newId(),
        title: `${p.title.trim()} (conflict copy)`,
        doc: p.doc,
        updatedAt: p.updatedAt,
        shareId: null,
        remoteId: null,
        remoteAt: null,
        dirty: true,
        version: 0,
        plan: p.plan,
      });
      // The server version comes down below, because remoteAt no longer matches.
      await store.patch(p.id, { dirty: false, remoteAt: null });
      out.conflicts += 1;
      out.changed = true;
      continue;
    }
    let uploads = await store.uploads();
    let failed = false;
    for (const src of docImages(p.doc).filter(
      (s) => s.startsWith("local:") && !uploads.has(s),
    )) {
      const file = await store.imageFile(src);
      if (!file) continue;
      const url = await step(remote.upload(file), out, p.title);
      if (!url) {
        failed = true;
        break;
      }
      await store.addUpload(src, url);
      uploads = await store.uploads();
    }
    if (failed) continue;
    const body = toServer(await store.pages(), uploads, p.doc);
    // The plan goes first: setPlan moves the server time, and update returns the newest one.
    if ((await step(remote.setPlan(rid, p.plan), out, p.title)) === null)
      continue;
    const saved = await step(remote.update(rid, p.title, body), out, p.title);
    if (!saved) continue;
    await store.markSaved(p.id, saved.updatedAt, p.version);
    onServer.set(rid, saved.updatedAt);
  }

  // Changes made on the server.
  for (const [rid, at] of onServer) {
    const pages = await store.pages();
    const here = pages.find((p) => p.remoteId === rid);
    const wanted = here
      ? !here.dirty && here.remoteAt !== at
      : !(await store.deleted()).includes(rid);
    if (!wanted) continue;
    const page = await step(remote.get(rid), out, rid);
    if (!page) continue;
    const now = await store.pages();
    const doc = fromServer(now, await store.uploads(), page.doc);
    const current = now.find((p) => p.remoteId === rid);
    // Edited here during the call: the next sync sees both changes and keeps a copy.
    if (current?.dirty) continue;
    if (current) {
      await store.patch(current.id, {
        title: page.title,
        doc,
        updatedAt: page.updatedAt,
        shareId: page.shareId,
        remoteAt: page.updatedAt,
        plan: page.plan,
      });
    } else {
      await store.insert({
        id: rid,
        title: page.title,
        doc,
        updatedAt: page.updatedAt,
        shareId: page.shareId,
        remoteId: rid,
        remoteAt: page.updatedAt,
        dirty: false,
        version: 0,
        plan: page.plan,
      });
    }
    out.changed = true;
  }
  return out;
}
