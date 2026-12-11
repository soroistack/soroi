import type { SuiteAppId } from "@soroi/suite";
import type { LucideIcon } from "lucide-react";
import { appLogos, liveApps } from "@soroi/suite";
import { Mail } from "lucide-react";

type BuiltApp = {
  id: SuiteAppId;
  status: "ready" | "soon";
  name: string;
  job: string;
  summary: string;
  logo: string;
  // A mid-lightness accent from the app's own theme. It reads on light and dark canvas.
  accent: string;
};

type PlannedApp = {
  id: string;
  status: "soon";
  name: string;
  job: string;
  summary: string;
  icon: LucideIcon;
};

export type SuiteApp = BuiltApp | PlannedApp;

function statusOf(id: SuiteAppId) {
  return liveApps.has(id) ? "ready" : "soon";
}

export const apps: SuiteApp[] = [
  {
    id: "notes",
    status: statusOf("notes"),
    name: "Notes",
    job: "Notes",
    summary:
      "Pages for your notes, linked to each other. Share one with a public link.",
    logo: appLogos.notes,
    accent: "oklch(0.68 0.12 155)",
  },
  {
    id: "docs",
    status: statusOf("docs"),
    name: "Docs",
    job: "Documents",
    summary:
      "Letters, offers and reports on real pages. Open Word files, download .docx or PDF.",
    logo: appLogos.docs,
    accent: "oklch(0.83 0.13 120)",
  },
  {
    id: "sheets",
    status: statusOf("sheets"),
    name: "Sheets",
    job: "Spreadsheets",
    summary:
      "Spreadsheets for the workspace, with tabs, formulas and CSV. Also a desktop app that works without an account.",
    logo: appLogos.sheets,
    accent: "oklch(0.72 0.15 130)",
  },
  {
    id: "secrets",
    status: statusOf("secrets"),
    name: "Secrets",
    job: "Passwords and secrets",
    summary:
      "Shared secrets per project. Each person has their own access, and one click takes it away.",
    logo: appLogos.secrets,
    accent: "oklch(0.66 0.13 274)",
  },
  {
    id: "calendar",
    status: statusOf("calendar"),
    name: "Calendar",
    job: "Calendars",
    summary:
      "Several calendars, shared on your terms. Add your team's calendars, and dated Notes pages show on their day.",
    logo: appLogos.calendar,
    accent: "oklch(0.7 0.15 320)",
  },
  {
    id: "photos",
    status: statusOf("photos"),
    name: "Photos",
    job: "Photos and videos",
    summary:
      "Every photo and video on one timeline, as the originals. Albums for your team, a map, and search by what is in the picture.",
    logo: appLogos.photos,
    accent: "oklch(0.78 0.14 115)",
  },
  {
    id: "files",
    status: statusOf("files"),
    name: "Files",
    job: "Files and folders",
    summary:
      "Store files and folders, preview them in the browser, and share them with a link or with your team.",
    logo: appLogos.files,
    accent: "oklch(0.72 0.13 35)",
  },
  {
    id: "pdf",
    status: statusOf("pdf"),
    name: "PDF",
    job: "Read, mark up and fill in PDFs",
    summary:
      "Read, highlight and fill in PDFs in the browser. Rotate, reorder, merge and split pages, then send them to Sign.",
    logo: appLogos.pdf,
    accent: "oklch(0.7 0.16 22)",
  },
  {
    id: "sign",
    status: statusOf("sign"),
    name: "Sign",
    job: "Signatures",
    summary:
      "Ask people to sign any file with Smart-ID or an e-mail code. Everyone gets the signed copy at the end.",
    logo: appLogos.sign,
    accent: "oklch(0.72 0.13 300)",
  },
  {
    id: "slides",
    status: statusOf("slides"),
    name: "Slides",
    job: "Slide decks",
    summary:
      "An Excalidraw canvas where frames are slides. Draw your talk, present it full screen, share a link.",
    logo: appLogos.slides,
    accent: "oklch(0.87 0.14 95)",
  },
  {
    id: "chat",
    status: statusOf("chat"),
    name: "Chat",
    job: "Team chat",
    summary:
      "Channels, direct messages and threads for your workspace, live in the browser. Mentions and files included.",
    logo: appLogos.chat,
    accent: "oklch(0.72 0.12 260)",
  },
  {
    id: "split",
    status: statusOf("split"),
    name: "Split",
    job: "Shared expenses",
    summary:
      "Split bills with friends, flatmates or the team. Guests need no account, and one click shows who pays whom to settle up.",
    logo: appLogos.split,
    accent: "oklch(0.72 0.12 205)",
  },
  {
    id: "map",
    status: statusOf("map"),
    name: "Map",
    job: "Maps and directions",
    summary:
      "Search places and plan drive, bike or walk routes anywhere. In Estonia, routes see live traffic and suggest parking near the end.",
    logo: appLogos.map,
    accent: "oklch(0.74 0.13 160)",
  },
  {
    id: "time",
    status: statusOf("time"),
    name: "Time",
    job: "Time tracking",
    summary:
      "Track hours from the web, a Chrome extension or the menu bar. Export the hours per client for invoices.",
    logo: appLogos.time,
    accent: "oklch(0.7 0.11 205)",
  },
  {
    id: "issues",
    status: statusOf("issues"),
    name: "Issues",
    job: "Issue tracking",
    summary: "Issues on boards for small teams. Fast, plain, keyboard first.",
    logo: appLogos.issues,
    accent: "oklch(0.8 0.13 75)",
  },
  {
    id: "git",
    status: statusOf("git"),
    name: "Git",
    job: "Git hosting",
    summary:
      "Repositories, merge requests and CI runs. Linked GitHub and GitLab repos work too.",
    logo: appLogos.git,
    accent: "oklch(0.7 0.16 52)",
  },
  {
    id: "deploy",
    status: statusOf("deploy"),
    name: "Deploy",
    job: "Servers and deploys",
    summary:
      "Push a repo and it runs on your server, with a database, a domain and backups.",
    logo: appLogos.deploy,
    accent: "oklch(0.72 0.14 180)",
  },
  {
    id: "errors",
    status: statusOf("errors"),
    name: "Errors",
    job: "Error tracking",
    summary:
      "Errors from all your apps in one inbox. Setup guides for Laravel, Next.js, Django and more.",
    logo: appLogos.errors,
    accent: "oklch(0.72 0.13 75)",
  },
  {
    id: "analytics",
    status: statusOf("analytics"),
    name: "Analytics",
    job: "Website analytics",
    summary:
      "The traffic of every app side by side. No cookies, so no consent banner.",
    logo: appLogos.analytics,
    accent: "oklch(0.66 0.17 290)",
  },
  {
    id: "translate",
    status: statusOf("translate"),
    name: "Translate",
    job: "Translations",
    summary:
      "Your app's texts in every language, with the reason for every change.",
    logo: appLogos.translate,
    accent: "oklch(0.68 0.12 232)",
  },
  {
    id: "design",
    status: statusOf("design"),
    name: "Design",
    job: "Design boards",
    summary:
      "Your agent designs the screens in React and Tailwind. See them all on one board, with everyone's cursors.",
    logo: appLogos.design,
    accent: "oklch(0.66 0.17 38)",
  },
  {
    id: "posts",
    status: statusOf("posts"),
    name: "Posts",
    job: "Social posts and ads",
    summary:
      "AI designs your post, you pick and refine it, then export every Instagram, Facebook and Google size.",
    logo: appLogos.posts,
    accent: "oklch(0.7 0.16 355)",
  },
  {
    id: "support",
    status: statusOf("support"),
    name: "Support",
    job: "Customer questions",
    summary:
      "A chat widget for your site and an e-mail address, answered from one team inbox. Your own agent can answer over MCP.",
    logo: appLogos.support,
    accent: "oklch(0.72 0.14 20)",
  },
  {
    id: "status",
    status: statusOf("status"),
    name: "Status",
    job: "Uptime checks and status pages",
    summary:
      "Check your apps and sites every few minutes and keep 90 days of uptime. Public status pages show incidents, maintenance and postmortems.",
    logo: appLogos.status,
    accent: "oklch(0.7 0.13 255)",
  },
  {
    id: "meet",
    status: statusOf("meet"),
    name: "Meet",
    job: "Video meetings",
    summary:
      "Video meetings in the browser from one link. Guests join with a name. Camera, microphone and screen share, on your own media server.",
    logo: appLogos.meet,
    accent: "oklch(0.76 0.11 35)",
  },
  {
    id: "mail",
    status: "soon",
    name: "Mail",
    job: "E-mail and SMS",
    summary: "One API to send e-mail and SMS from all your apps.",
    icon: Mail,
  },
];

export const readyApps = apps.filter(
  (app): app is BuiltApp => app.status === "ready",
);
export const soonApps = apps.filter((app) => app.status === "soon");
