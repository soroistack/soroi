import type { SuiteAppId } from "@soroi/suite";
import type { LucideIcon } from "lucide-react";
import { appLogos } from "@soroi/suite";
import { Mail, Plug, ReceiptText, Timer } from "lucide-react";

type ReadyApp = {
  id: SuiteAppId;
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
    id: "git",
    status: "ready",
    name: "Soroi Git",
    job: "Git hosting",
    summary:
      "Repositories, merge requests and CI runs. Linked GitHub and GitLab repos work too.",
    logo: appLogos.git,
    accent: "oklch(0.7 0.16 52)",
  },
  {
    id: "deploy",
    status: "ready",
    name: "Soroi Deploy",
    job: "Servers and deploys",
    summary:
      "Push a repo and it runs on your server, with a database, a domain and backups.",
    logo: appLogos.deploy,
    accent: "oklch(0.72 0.14 180)",
  },
  {
    id: "errors",
    status: "ready",
    name: "Soroi Errors",
    job: "Error tracking",
    summary:
      "Errors from all your apps in one inbox. Setup guides for Laravel, Next.js, Django and more.",
    logo: appLogos.errors,
    accent: "oklch(0.72 0.13 75)",
  },
  {
    id: "analytics",
    status: "ready",
    name: "Soroi Analytics",
    job: "Website analytics",
    summary:
      "The traffic of every app side by side. No cookies, so no consent banner.",
    logo: appLogos.analytics,
    accent: "oklch(0.66 0.17 290)",
  },
  {
    id: "translate",
    status: "ready",
    name: "Soroi Translate",
    job: "Translations",
    summary:
      "Your app's texts in every language, with the reason for every change.",
    logo: appLogos.translate,
    accent: "oklch(0.68 0.12 232)",
  },
  {
    id: "secrets",
    status: "ready",
    name: "Soroi Secrets",
    job: "Team secrets",
    summary:
      "Shared secrets per project. Each person has their own access, and one click takes it away.",
    logo: appLogos.secrets,
    accent: "oklch(0.66 0.13 274)",
  },
  {
    id: "design",
    status: "ready",
    name: "Soroi Design",
    job: "Screen design",
    summary:
      "Design screens in React and Tailwind, and let Claude edit them over MCP.",
    logo: appLogos.design,
    accent: "oklch(0.66 0.17 38)",
  },
  {
    id: "issues",
    status: "ready",
    name: "Soroi Issues",
    job: "Issue tracking",
    summary:
      "Issues on boards for small teams. Fast, plain, keyboard first.",
    logo: appLogos.issues,
    accent: "oklch(0.8 0.13 75)",
  },
  {
    id: "notes",
    status: "ready",
    name: "Soroi Notes",
    job: "Notes",
    summary:
      "Pages for your notes, linked to each other. Share one with a public link.",
    logo: appLogos.notes,
    accent: "oklch(0.68 0.12 155)",
  },
  {
    id: "time",
    status: "soon",
    name: "Soroi Time",
    job: "Time tracking",
    summary:
      "Track hours from the web, a Chrome extension or the terminal. Reports per client.",
    icon: Timer,
  },
  {
    id: "mail",
    status: "soon",
    name: "Soroi Mail",
    job: "E-mail and SMS",
    summary: "One API to send e-mail and SMS from all your apps.",
    icon: Mail,
  },
  {
    id: "split",
    status: "soon",
    name: "Soroi Split",
    job: "Shared expenses",
    summary: "Split bills with friends and see who owes whom.",
    icon: ReceiptText,
  },
  {
    id: "ai",
    status: "soon",
    name: "Soroi AI",
    job: "One AI key",
    summary:
      "Connect one Claude subscription or API key, and every app can use it.",
    icon: Plug,
  },
];

export const readyApps = apps.filter((app) => app.status === "ready");
export const soonApps = apps.filter((app) => app.status === "soon");
