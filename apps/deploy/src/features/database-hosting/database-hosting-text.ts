import type { DatabaseSize } from "~/features/databases/databases";

// Every text on the public database hosting page, in one place for translation (KAA-8).
// Components take their words from here and hold none of their own.
export const databaseHostingText = {
  meta: {
    title: "Managed Postgres hosting · Soroi Deploy",
    description:
      "A Postgres database on its own server, run for you: backups every few minutes, restore to any minute of the last 14 days, private or public access. Monthly prices from Soroi Deploy.",
  },
  hero: {
    title: "Postgres, run for you",
    lead: "Pick a size and a location. Soroi Deploy starts a server for your database, backs it up all day and gives you a connection string. You never log in to the server.",
    create: "Create a database",
    agent: "Set it up with an AI agent",
    invited: "Soroi Deploy is open to invited workspaces for now.",
    anatomyLabel: "The connection string you get, part by part",
  },
  // The parts of an example connection string and what each one means.
  anatomy: [
    { part: "postgresql://", note: null },
    { part: "app_admin", note: "Your user" },
    { part: ":", note: null },
    { part: "••••••••", note: "Shown once" },
    { part: "@", note: null },
    { part: "10.0.0.4", note: "Private address" },
    { part: ":5432", note: null },
    { part: "/app", note: "Your first database" },
    { part: "?sslmode=require", note: "Always TLS" },
  ],
  engines: {
    title: "Which databases",
    text: "PostgreSQL 17, or 16 if your app needs it. Each server runs one Postgres, and you can add more databases and users to it. MySQL, MariaDB and Redis are not offered.",
  },
  plans: {
    title: "Sizes and prices",
    text: "Every database gets its own server. Nobody else's queries run on it.",
    columns: {
      size: "Size",
      cpu: "CPU",
      memory: "Memory",
      disk: "Disk",
      price: "Per month",
    },
    sizes: {
      small: "Small",
      medium: "Medium",
      large: "Large",
      xlarge: "Extra large",
    } satisfies Record<DatabaseSize, string>,
    cpu: (cores: number) => `${cores} vCPU`,
    gigabytes: (gb: number) => `${gb} GB`,
    // The size's specs in one line, for narrow screens without the CPU, memory and disk columns.
    specs: (cores: number, memoryGb: number, diskGb: number) =>
      `${cores} vCPU, ${memoryGb} GB memory, ${diskGb} GB disk`,
    noPrice: "In the form",
    priced: (city: string) =>
      `Prices without VAT, for a database in ${city}. Backups are included. You pay by the hour, never more than the monthly price.`,
    unpriced:
      "Prices are not available right now. The form shows the monthly price before anything starts.",
    grow: "Grow the disk any time without downtime. A bigger size needs a restart of a few minutes.",
  },
  included: {
    title: "What you get",
    items: [
      [
        "Backups",
        "Every change goes to encrypted backup storage within 5 minutes. A full backup each week, a smaller one each day, all kept for 14 days.",
      ],
      [
        "Restore",
        "Pick any minute of the last 14 days. The copy starts as a new database next to the old one, so nothing is overwritten.",
      ],
      [
        "Tested backups",
        "Once a week Soroi Deploy restores a backup on its own and checks that the data is there.",
      ],
      [
        "Private access",
        "By default only your servers in the same region reach the database, over the private network.",
      ],
      [
        "Public access",
        "Turn it on to connect from your laptop or another cloud. Only the IP ranges you list get in, always over TLS.",
      ],
      [
        "Connection info",
        "Host, port, user and a ready connection string, with examples for psql, Node, Prisma, PHP and Python. The password shows once. Make a new one any time.",
      ],
      ["Live numbers", "CPU, connections and disk use while it runs."],
    ] as [name: string, text: string][],
  },
  start: {
    title: "From sign-up to a connection string",
    steps: [
      [
        "Make a Soroi account",
        "One account for every Soroi app. The database form opens right after.",
      ],
      [
        "Pick a size and a location",
        "You see the monthly price before anything starts.",
      ],
      [
        "Connect your app",
        "The server is ready in a few minutes. Copy the connection string into your app.",
      ],
    ] as [title: string, text: string][],
  },
  agent: {
    title: "Or ask your AI agent",
    text: "Soroi Deploy's tools are part of the Soroi MCP server. Your agent plans the database, you approve the price in Soroi Deploy, and the agent gets the connection details for your app.",
    password:
      "The password never passes through the agent. You see it once in Soroi Deploy.",
    addLabel: "Add Soroi to Claude Code",
    promptLabel: "Then ask",
    prompt:
      "Create a small Postgres 17 database called shop in Helsinki. Then show me how to connect my app to it.",
    toolsLabel: "Tools your agent can use",
    tools: [
      "create_database",
      "get_connection_info",
      "list_backups",
      "restore_database",
      "database_resize",
      "database_set_public_access",
    ],
  },
  closing: {
    title: "Start with a small database",
    priced: (price: string) =>
      `${price} a month, without VAT. Grow it when your app does.`,
    unpriced: "Grow it when your app does.",
  },
  copy: {
    command: "command",
    prompt: "prompt",
  },
};
