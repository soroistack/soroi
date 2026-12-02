// Shows where other signed-in people point on the same page, like in a shared design tool.
// It polls the server, so it needs no socket. The server keeps cursors in memory for a few seconds.
export interface PresenceOther {
  session: string;
  userId: string;
  name: string;
  x: number | null;
  y: number | null;
  editing: boolean;
}

const POLL_MS = 300;
const COLORS = [
  "#fb63c2",
  "#fcd38d",
  "#75df8f",
  "#c4a1ff",
  "#ff9f7a",
  "#85d8f5",
];

export function colorOf(userId: string) {
  let hash = 0;
  for (const char of userId) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return COLORS[Math.abs(hash) % COLORS.length] ?? COLORS[0];
}

function newSession() {
  return typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

function pageWidth() {
  return Math.max(document.documentElement.scrollWidth, 1);
}

export function startCursors(options: {
  shadow: ShadowRoot;
  base: string;
  token: () => string | null;
  editing: () => boolean;
  // Called when the people on the page change, for the bar.
  onPeople: (others: PresenceOther[]) => void;
}) {
  const session = newSession();
  const layer = document.createElement("div");
  layer.className = "cursors";
  options.shadow.prepend(layer);
  const elements = new Map<string, HTMLElement>();
  let others: PresenceOther[] = [];
  let x: number | null = null;
  let y: number | null = null;
  let busy = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastPeople = "";

  function onMove(event: PointerEvent) {
    x = Math.min(1, Math.max(0, event.pageX / pageWidth()));
    y = Math.max(0, event.pageY);
  }
  function onLeave(event: MouseEvent) {
    if (event.relatedTarget) return;
    x = null;
    y = null;
  }

  function element(other: PresenceOther) {
    const existing = elements.get(other.session);
    if (existing) return existing;
    const color = colorOf(other.userId);
    const node = document.createElement("div");
    node.className = "cursor";
    node.innerHTML = `<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 1.5 L15.5 8.2 L9.2 9.6 L6.6 16 Z" fill="${color}" stroke="#0a1120" stroke-width="1.2" stroke-linejoin="round"/></svg><span></span>`;
    node.querySelector("span")?.setAttribute("style", `background:${color}`);
    layer.append(node);
    elements.set(other.session, node);
    return node;
  }

  function render() {
    const width = pageWidth();
    const seen = new Set<string>();
    for (const other of others) {
      if (other.x === null || other.y === null) continue;
      seen.add(other.session);
      const node = element(other);
      const label = node.querySelector("span");
      const text = other.editing ? `${other.name} · editing` : other.name;
      if (label && label.textContent !== text) label.textContent = text;
      node.style.transform = `translate(${other.x * width - window.scrollX}px, ${other.y - window.scrollY}px)`;
    }
    for (const [id, node] of elements) {
      if (seen.has(id)) continue;
      node.remove();
      elements.delete(id);
    }
  }

  function send(body: Record<string, unknown>, keepalive = false) {
    const token = options.token();
    if (!token) return null;
    return fetch(`${options.base}/api/overlay/presence`, {
      method: "POST",
      keepalive,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ session, path: location.pathname, ...body }),
    });
  }

  async function tick() {
    if (!busy && !document.hidden) {
      busy = true;
      try {
        const response = await send({ x, y, editing: options.editing() });
        if (response?.ok) {
          const data = (await response.json()) as { others: PresenceOther[] };
          others = data.others;
        } else {
          others = [];
        }
      } catch {
        others = [];
      } finally {
        busy = false;
      }
      render();
      const people = others
        .map((other) => `${other.session}:${other.editing}`)
        .join(",");
      if (people !== lastPeople) {
        lastPeople = people;
        options.onPeople(others);
      }
    }
    timer = setTimeout(() => void tick(), POLL_MS);
  }

  function leave() {
    void send({ x: null, y: null, leaving: true }, true)?.catch(() => {});
  }

  document.addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("mouseout", onLeave);
  window.addEventListener("scroll", render, { passive: true });
  window.addEventListener("resize", render);
  window.addEventListener("pagehide", leave);
  void tick();

  return {
    stop() {
      clearTimeout(timer);
      leave();
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("mouseout", onLeave);
      window.removeEventListener("scroll", render);
      window.removeEventListener("resize", render);
      window.removeEventListener("pagehide", leave);
      layer.remove();
    },
  };
}
