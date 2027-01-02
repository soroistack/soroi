import type { SuiteAppId } from "@soroi/suite";

// The apps that read files from other apps, and where in the app that happens.
export const IMPORT_SOURCES: {
  app: SuiteAppId;
  path: string;
  data: string;
  from: string;
}[] = [
  {
    app: "secrets",
    path: "/import",
    data: "Passwords",
    from: "A CSV file from Bitwarden, 1Password, LastPass, Chrome, Firefox or Safari",
  },
  {
    app: "calendar",
    path: "/import",
    data: "Calendars",
    from: "An .ics file from Google Calendar, Apple Calendar or Outlook",
  },
  {
    app: "notes",
    path: "/import",
    data: "Notes",
    from: "A zip from Notion, an Obsidian vault or a folder of Markdown files",
  },
  {
    app: "issues",
    path: "/import",
    data: "Issues",
    from: "A CSV file from Linear or Jira. For workspace owners and admins",
  },
  {
    app: "docs",
    path: "/",
    data: "Documents",
    from: "Word and Markdown files, one at a time with Import file",
  },
  {
    app: "sheets",
    path: "/",
    data: "Spreadsheets",
    from: "Excel, OpenDocument and CSV files, one at a time with Open file",
  },
];
