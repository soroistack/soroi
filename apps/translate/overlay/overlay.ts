import type { PresenceOther } from "./cursors";
// Soroi Translate's in-page editor for dev and staging sites:
// <script src="https://copydeck.example/overlay.js" data-project="shop" defer></script>
import type { StoredGrant } from "./grant-store";
import type { OverlayKey } from "./match-texts";
import type { MarkedText } from "./page-scan";
import { colorOf, startCursors } from "./cursors";
import { readFindHash, readFindTarget, writeFindTarget } from "./find-target";
import { readGrant, writeGrant } from "./grant-store";
import { clearHighlights, HIGHLIGHT_SUPPORT, setHighlight } from "./highlights";
import { createMatcher, pickLocale, showsCurrentText } from "./match-texts";
import { PAGE_CSS, SHADOW_CSS } from "./overlay-styles";
import { applyText, clearMarks, MARK_ATTRIBUTE, scanPage } from "./page-scan";
import {
  readHidden,
  readShowAll,
  writeHidden,
  writeShowAll,
} from "./preferences";
import { staleAfterSave } from "./sync-state";

interface TextsResponse {
  project: { slug: string; name: string; sourceLocale: string };
  locales: { code: string; name: string }[];
  // Open branches. The editor can save to main or to one of them.
  branches: string[];
  user: { name: string };
  keys: OverlayKey[];
  // Steps to reach a key's page, written in Soroi Translate. Only for pages on this origin.
  guides: Record<string, { url: string; title: string; steps: string }[]>;
}

type Child = Node | string | null | false | undefined;

const SHORTCUT = /Mac|iPhone|iPad/.test(navigator.platform)
  ? "⌥⇧E"
  : "Alt+Shift+E";

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (name.startsWith("on") && typeof value === "function") {
      element.addEventListener(
        name.slice(2).toLowerCase(),
        value as EventListener,
      );
    } else if (name === "className") {
      element.className = String(value);
    } else {
      element.setAttribute(name, value === true ? "" : String(value));
    }
  }
  for (const child of children) {
    if (child) element.append(child);
  }
  return element;
}

function start() {
  const script = document.querySelector<HTMLScriptElement>(
    "script[data-project][src*='overlay.js']",
  );
  const project = script?.dataset.project;
  if (!script || !project) {
    console.warn(
      "Soroi Translate: add data-project to the overlay.js script tag.",
    );
    return;
  }
  const base = new URL(script.src).origin;
  const pageLocale = script.dataset.locale ?? document.documentElement.lang;
  // The branch this site runs (`translate pull --branch`). Saves go there unless the person picks another.
  const pageBranch = script.dataset.branch ?? "main";

  const host = h("div", { id: "copydeck-overlay" });
  const shadow = host.attachShadow({ mode: "open" });
  shadow.append(h("style", {}, SHADOW_CSS));
  const bar = h("div", {
    className: "bar",
    role: "toolbar",
    "aria-label": "Soroi Translate",
  });
  const guide = h("div", {
    className: "guide",
    role: "status",
    "aria-label": "Soroi Translate search",
  });
  shadow.append(guide, bar);
  document.body.append(host);
  document.head.append(h("style", { id: "copydeck-page-css" }, PAGE_CSS));

  let grant: StoredGrant | null = readGrant(base, project);
  let texts: TextsResponse | null = null;
  let locale = "";
  let editing = false;
  let found = 0;
  let notice = "";
  let card: HTMLElement | null = null;
  let observer: MutationObserver | null = null;
  let rescanTimer: ReturnType<typeof setTimeout> | undefined;
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  const marks = new WeakMap<Element, MarkedText>();
  // Keys already reported per page address, so each page is sent once per key.
  const reported = new Map<string, Set<string>>();

  const fromHash = readFindHash(location.hash);
  if (fromHash) {
    writeFindTarget(project, fromHash);
    history.replaceState(history.state, "", location.href.split("#")[0]);
  }
  let findKey = readFindTarget(project);
  let findHidden = false;
  let showAll = readShowAll();
  // A Soroi Translate link brings the bar back, because the person came to edit.
  let hidden = findKey ? false : readHidden(project);
  let hovered: Element | null = null;
  // Other signed-in people on this page, from the presence poll.
  let people: PresenceOther[] = [];
  if (!HIGHLIGHT_SUPPORT)
    document.documentElement.classList.add("copydeck-no-highlight-api");

  async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await fetch(`${base}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${grant?.token ?? ""}`,
        "Content-Type": "application/json",
      },
    });
    const body = (await response.json().catch(() => ({}))) as T & {
      error?: string;
    };
    if (response.status === 401) signOut();
    if (!response.ok)
      throw new Error(
        body.error ?? `Soroi Translate answered ${response.status}.`,
      );
    return body;
  }

  function signOut() {
    grant = null;
    writeGrant(base, project ?? "", null);
    stopEditing();
  }

  function connect() {
    const url = `${base}/overlay/connect?project=${encodeURIComponent(project ?? "")}&origin=${encodeURIComponent(location.origin)}`;
    window.open(url, "copydeck-connect", "width=480,height=640");
  }

  window.addEventListener("message", (event) => {
    const data = event.data as Partial<
      StoredGrant & { type: string; project: string; expiresAt: string }
    >;
    if (
      event.origin !== base ||
      data?.type !== "copydeck:grant" ||
      data.project !== project
    )
      return;
    if (!data.token || !data.expiresAt) return;
    grant = {
      token: data.token,
      expiresAt: String(data.expiresAt),
      userName: data.userName ?? "",
    };
    writeGrant(base, project, grant);
    void startEditing();
  });

  function rescan() {
    if (!texts) return;
    const match = createMatcher(texts.keys, locale);
    found = scanPage(host, match, marks);
    hovered = null;
    paintHighlights();
    reportSeen();
    findTarget();
    renderBar();
  }

  function markedEntries() {
    const entries: MarkedText[] = [];
    for (const element of document.querySelectorAll(`[${MARK_ATTRIBUTE}]`)) {
      const entry = marks.get(element);
      if (entry) entries.push(entry);
    }
    return entries;
  }

  function paintHighlights() {
    document.documentElement.classList.toggle(
      "copydeck-show",
      editing && showAll,
    );
    setHighlight("copydeck-all", editing && showAll ? markedEntries() : []);
  }

  function toggleShowAll() {
    showAll = !showAll;
    writeShowAll(showAll);
    paintHighlights();
    renderBar();
  }

  function hide() {
    if (editing) stopEditing();
    stopFinding();
    hidden = true;
    writeHidden(project ?? "", true);
    renderBar();
  }

  function unhide() {
    hidden = false;
    writeHidden(project ?? "", false);
    renderBar();
  }

  // Tints the text under the pointer, so a person sees what a click edits.
  function onPageHover(event: MouseEvent) {
    const target = event.composedPath().includes(host)
      ? null
      : ((event.target as Element | null)?.closest?.(`[${MARK_ATTRIBUTE}]`) ??
        null);
    if (target === hovered) return;
    hovered = target;
    const entry = target ? marks.get(target) : undefined;
    setHighlight("copydeck-hover", entry ? [entry] : []);
  }

  // Tells Soroi Translate which keys this page shows. Texts that match several keys are left out.
  function reportSeen() {
    const url = location.href.split("#")[0] ?? location.href;
    const sent = reported.get(url) ?? new Set<string>();
    reported.set(url, sent);
    const keys = new Set<string>();
    for (const element of document.querySelectorAll(`[${MARK_ATTRIBUTE}]`)) {
      const entry = marks.get(element);
      const key = entry?.keys.length === 1 ? entry.keys[0] : undefined;
      if (key && !sent.has(key)) keys.add(key);
    }
    if (keys.size === 0) return;
    for (const key of keys) sent.add(key);
    api("/api/overlay/seen", {
      method: "POST",
      body: JSON.stringify({ url, title: document.title, keys: [...keys] }),
    }).catch(() => {
      for (const key of keys) sent.delete(key);
    });
  }

  function stopFinding() {
    findKey = null;
    findHidden = false;
    writeFindTarget(project ?? "", null);
    renderBar();
  }

  // Scrolls to the text of the key from a Soroi Translate link and opens its editor.
  function findTarget() {
    if (!findKey || card) return;
    let hidden = false;
    for (const element of document.querySelectorAll(`[${MARK_ATTRIBUTE}]`)) {
      const entry = marks.get(element);
      if (!entry?.keys.includes(findKey)) continue;
      if (element.getClientRects().length === 0) {
        hidden = true;
        continue;
      }
      const key = findKey;
      stopFinding();
      element.scrollIntoView({ block: "center" });
      // After the scroll event, which closes open cards.
      setTimeout(() => openCard(element, entry, key), 150);
      return;
    }
    findHidden = hidden;
  }

  async function startEditing() {
    notice = "Loading texts…";
    renderBar();
    try {
      texts = await api<TextsResponse>("/api/overlay/texts");
    } catch (error) {
      notice = error instanceof Error ? error.message : "Could not load texts.";
      renderBar();
      return;
    }
    locale = pickLocale(
      pageLocale,
      texts.locales.map((item) => item.code),
      texts.project.sourceLocale,
    );
    editing = true;
    notice = "";
    document.documentElement.classList.add("copydeck-editing");
    document.addEventListener("click", onPageClick, true);
    document.addEventListener("keydown", onPageKey, true);
    document.addEventListener("mouseover", onPageHover, true);
    observer = new MutationObserver((records) => {
      if (records.every((record) => host.contains(record.target))) return;
      clearTimeout(rescanTimer);
      rescanTimer = setTimeout(rescan, 200);
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    rescan();
  }

  function stopEditing() {
    editing = false;
    closeCard();
    observer?.disconnect();
    observer = null;
    document.documentElement.classList.remove("copydeck-editing");
    document.removeEventListener("click", onPageClick, true);
    document.removeEventListener("keydown", onPageKey, true);
    document.removeEventListener("mouseover", onPageHover, true);
    hovered = null;
    clearMarks();
    clearHighlights();
    paintHighlights();
    renderBar();
  }

  // While editing, a click on a marked text opens the editor instead of following links or buttons.
  // While it looks for a key, the page works as usual, so a person can click through the flow.
  function onPageClick(event: MouseEvent) {
    const path = event.composedPath();
    if (path.includes(host) || findKey) return;
    const target = (event.target as Element | null)?.closest?.(
      `[${MARK_ATTRIBUTE}]`,
    );
    if (!target) return;
    const entry = marks.get(target);
    if (!entry) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    openCard(target, entry);
  }

  function onPageKey(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    if (card) closeCard();
    else stopEditing();
  }

  function closeCard() {
    card?.remove();
    card = null;
    setHighlight("copydeck-open", []);
    document
      .querySelector("[data-copydeck-open]")
      ?.removeAttribute("data-copydeck-open");
  }

  function place(target: Element, element: HTMLElement) {
    const rect = target.getBoundingClientRect();
    const width = Math.min(360, window.innerWidth - 24);
    const left = Math.max(
      12,
      Math.min(rect.left, window.innerWidth - width - 12),
    );
    // The card is in the DOM by now, so its real height decides above or below.
    const height = Math.min(element.offsetHeight, window.innerHeight - 24);
    const below = rect.bottom + 8;
    const top =
      below + height < window.innerHeight - 12
        ? below
        : Math.max(12, rect.top - height - 8);
    element.style.left = `${left}px`;
    element.style.top = `${top}px`;
  }

  function openCard(target: Element, entry: MarkedText, preferred?: string) {
    if (!texts) return;
    closeCard();
    target.setAttribute("data-copydeck-open", "");
    setHighlight("copydeck-open", [entry]);
    const data = texts;
    let key =
      preferred && entry.keys.includes(preferred)
        ? preferred
        : (entry.keys[0] ?? "");
    const lastMessage = sessionStorage.getItem("copydeck:message") ?? "";
    // The page's language first, then the project's order.
    const locales = [
      ...data.locales.filter((item) => item.code === locale),
      ...data.locales.filter((item) => item.code !== locale),
    ];
    const inputs = new Map<string, HTMLTextAreaElement>();

    const fields = h("div", { className: "fields" });
    const syncHint = h("p", { className: "notice" });
    const message = h("input", {
      value: lastMessage,
      placeholder: "e.g. Shorter button text, task ABC-42",
    }) as HTMLInputElement;
    const remembered = sessionStorage.getItem("copydeck:branch");
    let branch =
      [remembered, pageBranch].find(
        (name) => name === "main" || (name && data.branches.includes(name)),
      ) ?? "main";
    const branchSelect = h(
      "select",
      {
        "aria-label": "Save to",
        onChange: (event: Event) => {
          branch = (event.target as HTMLSelectElement).value;
          sessionStorage.setItem("copydeck:branch", branch);
          syncBranch();
          showKey();
        },
      },
      ...["main", ...data.branches].map((name) =>
        h("option", { value: name, selected: name === branch }, name),
      ),
    ) as HTMLSelectElement;
    const branchRow = h("label", {}, "Save to", branchSelect);
    const keyLine = h("span", { className: "key" });
    const openLink = h(
      "a",
      { target: "_blank", rel: "noopener" },
      "Open in Soroi Translate",
    );
    const error = h("p", { className: "error", role: "alert" });
    const outdated = h("p", { className: "notice" });
    const save = h("button", { className: "primary", type: "submit" }, "Save");
    const pageText =
      entry.target.kind === "text"
        ? (entry.target.node.nodeValue ?? "")
        : (entry.target.element.getAttribute("placeholder") ?? "");

    function current() {
      return data.keys.find((item) => item.key === key);
    }

    // The text the chosen branch shows: its own, or main's where it changed nothing.
    function shownText(code: string) {
      const entryKey = current();
      if (branch !== "main") {
        const own = entryKey?.branches?.[branch]?.[code];
        if (own !== undefined) return own;
      }
      return entryKey?.values[code] ?? "";
    }

    function edited() {
      const changes: Record<string, string> = {};
      for (const [code, input] of inputs) {
        if (input.value !== shownText(code)) changes[code] = input.value;
      }
      return changes;
    }

    // Warns before saving that the languages left alone may now say something else.
    function updateSyncHint() {
      const entryKey = current();
      if (!entryKey || branch !== "main") {
        syncHint.textContent = "";
        return;
      }
      const before = entryKey.stale ?? {};
      const after = staleAfterSave(entryKey, edited());
      const added = Object.keys(after).filter(
        (code) => !before[code] || after[code]?.length !== before[code].length,
      );
      syncHint.textContent =
        added.length > 0
          ? `${added.map((code) => code.toUpperCase()).join(", ")} will be marked as may be out of sync. Update ${added.length === 1 ? "it" : "them"} too, or save as is.`
          : "";
    }

    function showKey() {
      const entryKey = current();
      keyLine.textContent = key;
      outdated.textContent =
        entryKey && !showsCurrentText(pageText, entryKey, locale)
          ? "This page shows an older text. Soroi Translate already has the one below. Run translate pull to update the app."
          : "";
      openLink.setAttribute(
        "href",
        `${base}/p/${encodeURIComponent(project ?? "")}?key=${encodeURIComponent(key)}`,
      );
      inputs.clear();
      fields.replaceChildren(
        ...locales.map((item) => {
          const input = h("textarea", {
            "aria-label": `${item.name} text`,
            placeholder: `No ${item.name} text yet`,
            onInput: updateSyncHint,
          }) as HTMLTextAreaElement;
          input.value = shownText(item.code);
          inputs.set(item.code, input);
          const since =
            branch === "main" ? entryKey?.stale?.[item.code] : undefined;
          return h(
            "label",
            {},
            h(
              "span",
              { className: "lang" },
              h("b", {}, item.code),
              item.name,
              since
                ? h(
                    "span",
                    {
                      className: "stale",
                      title: `${since.map((code) => code.toUpperCase()).join(", ")} changed after this text.`,
                    },
                    "may be out of sync",
                  )
                : null,
            ),
            input,
          );
        }),
      );
      updateSyncHint();
    }

    function syncBranch() {
      save.className = branch === "main" ? "primary" : "branch";
      save.textContent = branch === "main" ? "Save" : `Save to ${branch}`;
      updateSyncHint();
    }

    const picker =
      entry.keys.length > 1
        ? h(
            "select",
            {
              "aria-label": "Key",
              onChange: (event: Event) => {
                key = (event.target as HTMLSelectElement).value;
                showKey();
              },
            },
            ...entry.keys.map((option) =>
              h("option", { value: option, selected: option === key }, option),
            ),
          )
        : null;

    const form = h(
      "form",
      {
        className: "card",
        "aria-label": "Edit text",
        onSubmit: (event: Event) => {
          event.preventDefault();
          void submit();
        },
        onKeyDown: (event: KeyboardEvent) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter")
            void submit();
          if (event.key === "Escape") closeCard();
        },
      },
      h(
        "div",
        { className: "row" },
        keyLine,
        h("span", { className: "spacer" }),
        openLink,
      ),
      picker,
      entry.keys.length > 1
        ? h(
            "p",
            { className: "subtle" },
            "This text belongs to more than one key. Pick the right one.",
          )
        : null,
      outdated,
      fields,
      syncHint,
      h("label", {}, "Why? (optional)", message),
      data.branches.length > 0 ? branchRow : null,
      error,
      h(
        "div",
        { className: "row" },
        h("span", { className: "spacer" }),
        h(
          "button",
          { type: "button", className: "ghost", onClick: closeCard },
          "Cancel",
        ),
        save,
      ),
    ) as HTMLFormElement;

    async function submit() {
      error.textContent = "";
      const changes = edited();
      if (Object.keys(changes).length === 0) {
        flash("Nothing changed");
        closeCard();
        return;
      }
      save.disabled = true;
      sessionStorage.setItem("copydeck:message", message.value);
      try {
        const result = await api<{ changeNumber: number | null }>(
          "/api/overlay/save",
          {
            method: "POST",
            body: JSON.stringify({
              message: message.value,
              branch: branch === "main" ? undefined : branch,
              edits: Object.entries(changes).map(([code, value]) => ({
                key,
                locale: code,
                value,
              })),
            }),
          },
        );
        const entryKey = current();
        let staleNow: string[] = [];
        if (entryKey && branch !== "main") {
          entryKey.branches = entryKey.branches ?? {};
          Object.assign((entryKey.branches[branch] ??= {}), changes);
        } else if (entryKey) {
          const before = entryKey.stale ?? {};
          entryKey.stale = staleAfterSave(entryKey, changes);
          staleNow = Object.keys(entryKey.stale).filter(
            (code) => entryKey.stale?.[code]?.length !== before[code]?.length,
          );
          Object.assign(entryKey.values, changes);
        }
        const pageValue = changes[locale];
        if (
          branch === pageBranch &&
          pageValue !== undefined &&
          !/\{|%[sd]/.test(pageValue)
        )
          applyText(entry, pageValue);
        const saved = result.changeNumber
          ? `Saved as change #${result.changeNumber}${branch === "main" ? "" : ` on ${branch}`}`
          : "Nothing changed";
        flash(
          staleNow.length > 0
            ? `${saved}. ${staleNow.map((code) => code.toUpperCase()).join(", ")} may be out of sync.`
            : saved,
          staleNow.length > 0 ? 6000 : 3000,
        );
        closeCard();
        rescan();
      } catch (problem) {
        error.textContent =
          problem instanceof Error ? problem.message : "Saving failed.";
      } finally {
        save.disabled = false;
      }
    }

    showKey();
    syncBranch();
    shadow.append(form);
    place(target, form);
    card = form;
    inputs.get(locale)?.focus();
  }

  function renderGuide() {
    if (!findKey || !editing) {
      guide.replaceChildren();
      guide.hidden = true;
      return;
    }
    const places = texts?.guides[findKey] ?? [];
    guide.hidden = false;
    guide.replaceChildren(
      h(
        "div",
        { className: "row" },
        h(
          "p",
          { className: "title" },
          "Looking for ",
          h("span", { className: "key" }, findKey),
        ),
        h(
          "button",
          { className: "ghost", onClick: stopFinding },
          "Stop looking",
        ),
      ),
      h(
        "p",
        { className: "muted" },
        findHidden
          ? "It is on this page but hidden, e.g. in a closed menu or tab. Open it and the editor finds it."
          : "It is not on this page. Go to it in the app and the editor finds it.",
      ),
      ...places.map((place) =>
        h(
          "div",
          { className: "steps" },
          place.url.split("#")[0] === location.href.split("#")[0]
            ? null
            : h("a", { href: place.url }, place.title || place.url),
          h("p", {}, place.steps),
        ),
      ),
    );
  }

  function renderBar() {
    renderGuide();
    // Editing and finding a key open the bar. Done folds it back to the dot.
    const collapsed = hidden && !editing && !findKey;
    bar.classList.toggle("compact", collapsed);
    if (collapsed) {
      bar.replaceChildren(
        h(
          "button",
          {
            className: "dot",
            title: `Show Soroi Translate (${SHORTCUT} edits texts)`,
            "aria-label": "Show Soroi Translate",
            onClick: unhide,
          },
          h("i"),
        ),
      );
      return;
    }
    const parts: Child[] = [
      h("span", { className: "brand" }, h("i"), "Soroi Translate"),
    ];
    const names = new Map(people.map((other) => [other.userId, other.name]));
    if (grant && names.size > 0)
      parts.push(
        h(
          "span",
          { className: "people", "aria-label": "Also on this page" },
          ...[...names].map(([userId, name]) =>
            h(
              "span",
              {
                className: "person",
                title: name,
                style: `background:${colorOf(userId)}`,
              },
              name
                .split(/\s+/)
                .map((part) => part[0] ?? "")
                .join("")
                .slice(0, 2)
                .toUpperCase(),
            ),
          ),
        ),
      );
    if (!grant) {
      parts.push(
        h(
          "button",
          { className: "primary", onClick: connect },
          findKey ? `Sign in to find ${findKey}` : "Sign in to edit texts",
        ),
      );
    } else if (!editing) {
      parts.push(
        notice
          ? h("span", { className: "muted" }, notice)
          : h("span", { className: "subtle" }, grant.userName),
        h(
          "button",
          {
            className: "primary",
            title: SHORTCUT,
            onClick: () => void startEditing(),
          },
          "Edit texts",
        ),
        h(
          "button",
          {
            className: "icon ghost",
            title: "Sign out of Soroi Translate",
            "aria-label": "Sign out",
            onClick: signOut,
          },
          "×",
        ),
      );
    } else {
      parts.push(
        notice
          ? h("span", { className: "note" }, notice)
          : h(
              "button",
              {
                className: "toggle",
                "aria-pressed": String(showAll),
                title: "Tint every text you can edit",
                onClick: toggleShowAll,
              },
              h("span", { className: "switch" }),
              "Highlight",
              h("span", { className: "count" }, String(found)),
            ),
        h(
          "button",
          { onClick: stopEditing, title: `Esc or ${SHORTCUT}` },
          "Done",
        ),
      );
    }
    parts.push(
      h(
        "button",
        {
          className: "icon ghost",
          title: "Hide Soroi Translate on this site",
          "aria-label": "Hide Soroi Translate",
          onClick: hide,
        },
        "−",
      ),
    );
    bar.replaceChildren(
      ...parts.filter((part): part is Node | string => Boolean(part)),
    );
  }

  function flash(message: string, duration = 3000) {
    notice = message;
    renderBar();
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => {
      notice = "";
      renderBar();
    }, duration);
  }

  // Alt+Shift+E (Option+Shift+E on a Mac) turns edit mode on and off on any page of the app.
  document.addEventListener(
    "keydown",
    (event) => {
      if (
        event.code !== "KeyE" ||
        !event.altKey ||
        !event.shiftKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      event.preventDefault();
      if (!grant) connect();
      else if (editing) stopEditing();
      else void startEditing();
    },
    true,
  );
  startCursors({
    shadow,
    base,
    token: () => grant?.token ?? null,
    editing: () => editing,
    onPeople: (others) => {
      people = others;
      renderBar();
    },
  });
  window.addEventListener("scroll", closeCard, { passive: true });
  renderBar();
  if (findKey && grant) void startEditing();
}

if (document.readyState === "loading")
  document.addEventListener("DOMContentLoaded", start);
else start();
