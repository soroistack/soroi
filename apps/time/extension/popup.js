import { timerApi } from "./server.js";

// Same names as the web app's project colours (features/projects/project-colors.ts).
const COLORS = {
  teal: "oklch(0.68 0.11 205)",
  blue: "oklch(0.62 0.15 255)",
  violet: "oklch(0.6 0.16 295)",
  pink: "oklch(0.65 0.17 350)",
  red: "oklch(0.62 0.18 25)",
  orange: "oklch(0.7 0.15 60)",
  yellow: "oklch(0.78 0.14 90)",
  green: "oklch(0.66 0.14 145)",
  slate: "oklch(0.6 0.03 255)",
};

const app = document.getElementById("app");
let ticker = 0;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(
    ...children.filter((child) => child !== null && child !== undefined),
  );
  return node;
}

function clock(since) {
  const seconds = Math.max(
    0,
    Math.floor((Date.now() - Date.parse(since)) / 1000),
  );
  const h = Math.floor(seconds / 3600);
  const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const s = String(seconds % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function projectLabel(project) {
  if (!project) return el("span", { className: "project" }, "No project");
  const dot = el("span", { className: "dot" });
  dot.style.background = COLORS[project.color] ?? COLORS.slate;
  const client = project.client ? ` · ${project.client}` : "";
  return el("span", { className: "project" }, dot, `${project.name}${client}`);
}

async function act(path, body) {
  for (const button of app.querySelectorAll("button")) button.disabled = true;
  try {
    render(await timerApi(path, body));
  } catch (error) {
    render(null, error.message);
  }
}

function render(state, error) {
  clearInterval(ticker);
  app.replaceChildren();
  if (!state) {
    app.append(
      el("p", { className: "error" }, error ?? "Soroi Time did not answer."),
    );
    app.append(
      el(
        "button",
        { className: "primary", onclick: () => void load() },
        "Try again",
      ),
    );
    return;
  }
  document.getElementById("open").href = state.base;
  if (state.signedOut) {
    app.append(
      el(
        "p",
        { className: "muted" },
        "Sign in to Soroi Time in this browser, then open this again.",
      ),
      el(
        "button",
        {
          className: "primary",
          onclick: () => chrome.tabs.create({ url: state.base }),
        },
        "Sign in",
      ),
    );
    return;
  }
  const projects = new Map(
    state.projects.map((project) => [project.id, project]),
  );
  if (state.running) {
    const time = el(
      "span",
      { className: "clock" },
      clock(state.running.startedAt),
    );
    ticker = setInterval(
      () => (time.textContent = clock(state.running.startedAt)),
      1000,
    );
    app.append(
      el(
        "div",
        { className: "running" },
        el("span", { className: "label" }, "Running"),
        el("strong", {}, state.running.description || "No description"),
        projectLabel(projects.get(state.running.projectId)),
      ),
      el(
        "div",
        { className: "row" },
        time,
        el(
          "button",
          { className: "stop", onclick: () => void act("/stop", {}) },
          "Stop",
        ),
      ),
    );
  } else {
    const description = el("input", {
      placeholder: "What are you working on?",
      ariaLabel: "Description",
    });
    const project = el(
      "select",
      { ariaLabel: "Project" },
      el("option", { value: "" }, "No project"),
      ...state.projects.map((item) =>
        el(
          "option",
          { value: item.id },
          item.client ? `${item.name} · ${item.client}` : item.name,
        ),
      ),
    );
    const start = () =>
      void act("/start", {
        description: description.value,
        projectId: project.value || null,
      });
    description.addEventListener("keydown", (event) => {
      if (event.key === "Enter") start();
    });
    app.append(
      description,
      project,
      el(
        "div",
        { className: "row" },
        el("span", { className: "clock muted" }, "0:00:00"),
        el("button", { className: "primary", onclick: start }, "Start"),
      ),
    );
    queueMicrotask(() => description.focus());
  }
  if (error) app.append(el("p", { className: "error" }, error));
  const recent = state.recent.filter(
    (item) =>
      !state.running ||
      item.description !== state.running.description ||
      item.projectId !== state.running.projectId,
  );
  if (recent.length) {
    app.append(
      el("span", { className: "label" }, "Start again"),
      el(
        "ul",
        { className: "recent" },
        ...recent
          .slice(0, 5)
          .map((item) =>
            el(
              "li",
              {},
              el(
                "button",
                { onclick: () => void act("/start", item) },
                el("span", {}, item.description || "No description"),
                projectLabel(projects.get(item.projectId)),
              ),
            ),
          ),
      ),
    );
  }
}

async function load() {
  try {
    render(await timerApi());
  } catch (error) {
    render(null, error.message);
  }
}

void load();
