import type { LucideIcon } from "lucide-react";
import {
  KeyRound,
  ListTodo,
  Mail,
  PenTool,
  Plug,
  ReceiptText,
  Timer,
} from "lucide-react";

type ReadyApp = {
  id: string;
  status: "ready";
  name: string;
  job: string;
  summary: string;
  logo: string;
  // A mid-lightness accent from the app's own theme. It reads on light and dark canvas.
  accent: string;
};

type SoonApp = {
  id: string;
  status: "soon";
  name: string;
  job: string;
  summary: string;
  icon: LucideIcon;
};

export type SuiteApp = ReadyApp | SoonApp;

export const apps: SuiteApp[] = [
  {
    id: "plaingit",
    status: "ready",
    name: "PlainGit",
    job: "Git hosting",
    summary:
      "Repositories, merge requests and CI runs. Linked GitHub and GitLab repos work too.",
    logo: "/apps/plaingit.svg",
    accent: "oklch(0.7 0.16 52)",
  },
  {
    id: "dokkr",
    status: "ready",
    name: "Dokkr",
    job: "Servers and deploys",
    summary:
      "Push a repo and it runs on your server, with a database, a domain and backups.",
    logo: "/apps/dokkr.svg",
    accent: "oklch(0.72 0.14 180)",
  },
  {
    id: "hibi",
    status: "ready",
    name: "Hibi",
    job: "Error tracking",
    summary:
      "Errors from all your apps in one inbox. Setup guides for Laravel, Next.js, Django and more.",
    logo: "/apps/hibi.svg",
    accent: "oklch(0.72 0.13 75)",
  },
  {
    id: "glance",
    status: "ready",
    name: "Glance",
    job: "Analytics",
    summary:
      "The traffic of every app side by side. No cookies, so no consent banner.",
    logo: "/apps/glance.svg",
    accent: "oklch(0.66 0.17 290)",
  },
  {
    id: "copydeck",
    status: "ready",
    name: "Copydeck",
    job: "Translations",
    summary:
      "Your app's texts in every language, with the reason for every change.",
    logo: "/apps/copydeck.svg",
    accent: "oklch(0.68 0.12 232)",
  },
  {
    id: "tracker",
    status: "soon",
    name: "Tracker",
    job: "Issues",
    summary:
      "Issues and projects for small teams. Fast, plain, keyboard first.",
    icon: ListTodo,
  },
  {
    id: "time",
    status: "soon",
    name: "Time",
    job: "Time tracking",
    summary:
      "Track hours from the web, a Chrome extension or the terminal. Reports per client.",
    icon: Timer,
  },
  {
    id: "comms",
    status: "soon",
    name: "Comms",
    job: "E-mail and SMS",
    summary: "One API to send e-mail and SMS from all your apps.",
    icon: Mail,
  },
  {
    id: "secrets",
    status: "soon",
    name: "Secrets",
    job: "Team secrets",
    summary:
      "Shared secrets per project. Each person has their own access, and one click takes it away.",
    icon: KeyRound,
  },
  {
    id: "split",
    status: "soon",
    name: "Split",
    job: "Shared expenses",
    summary: "Split bills with friends and see who owes whom.",
    icon: ReceiptText,
  },
  {
    id: "ai",
    status: "soon",
    name: "AI connector",
    job: "One AI key",
    summary:
      "Connect one Claude subscription or API key, and every app can use it.",
    icon: Plug,
  },
  {
    id: "design",
    status: "soon",
    name: "Design",
    job: "Screen design",
    summary:
      "Design screens in React and Tailwind, and let Claude edit them over MCP.",
    icon: PenTool,
  },
];

export const readyApps = apps.filter((app) => app.status === "ready");
export const soonApps = apps.filter((app) => app.status === "soon");
