import type { DatabaseSize } from "~/features/databases/databases";
import type { Format } from "~/features/i18n/format";
import type { Translate } from "~/features/i18n/translator";
import { useFormat, useT } from "~/features/i18n/use-t";

// MCP tool names stay as they are in every language. A test checks that they exist.
export const AGENT_TOOLS = [
  "create_database",
  "get_connection_info",
  "list_backups",
  "restore_database",
  "database_resize",
  "database_set_public_access",
];

// Every text on the public database hosting page, in one place.
// Components take their words from here and hold none of their own.
export function databaseHostingText(t: Translate, format: Format) {
  return {
    meta: {
      title: t(
        "databaseHosting.meta.title",
      ),
      description: t(
        "databaseHosting.meta.description",
      ),
    },
    hero: {
      title: t("databaseHosting.hero.title"),
      lead: t(
        "databaseHosting.hero.lead",
      ),
      create: t("databaseHosting.hero.create"),
      agent: t("databaseHosting.hero.agent"),
      invited: t(
        "databaseHosting.hero.invited",
      ),
      anatomyLabel: t(
        "databaseHosting.hero.anatomyLabel",
      ),
    },
    // The parts of an example connection string and what each one means.
    anatomy: [
      { part: "postgresql://", note: null },
      { part: "app_admin", note: t("databaseHosting.anatomy.user") },
      { part: ":", note: null },
      {
        part: "••••••••",
        note: t("databaseHosting.anatomy.password"),
      },
      { part: "@", note: null },
      {
        part: "10.0.0.4",
        note: t("databaseHosting.anatomy.host"),
      },
      { part: ":5432", note: null },
      {
        part: "/app",
        note: t("databaseHosting.anatomy.database"),
      },
      {
        part: "?sslmode=require",
        note: t("databaseHosting.anatomy.tls"),
      },
    ],
    engines: {
      title: t("databaseHosting.engines.title"),
      text: t(
        "databaseHosting.engines.text",
      ),
    },
    plans: {
      title: t("databaseHosting.plans.title"),
      text: t(
        "databaseHosting.plans.text",
      ),
      columns: {
        size: t("databaseHosting.plans.columns.size"),
        cpu: t("databaseHosting.plans.columns.cpu"),
        memory: t("databaseHosting.plans.columns.memory"),
        disk: t("databaseHosting.plans.columns.disk"),
        price: t("databaseHosting.plans.columns.price"),
      },
      sizes: {
        small: t("databaseHosting.plans.sizes.small"),
        medium: t("databaseHosting.plans.sizes.medium"),
        large: t("databaseHosting.plans.sizes.large"),
        xlarge: t("databaseHosting.plans.sizes.xlarge"),
      } satisfies Record<DatabaseSize, string>,
      cpu: (cores: number) =>
        t("databaseHosting.plans.cpu", { cores }),
      gigabytes: (gb: number) =>
        t("databaseHosting.plans.gigabytes", { gb }),
      // The size's specs in one line, for narrow screens without the CPU, memory and disk columns.
      specs: (cores: number, memoryGb: number, diskGb: number) =>
        t(
          "databaseHosting.plans.specs",
          { cores, memoryGb, diskGb },
        ),
      noPrice: t("databaseHosting.plans.noPrice"),
      priced: (city: string) =>
        t(
          "databaseHosting.plans.priced",
          { city },
        ),
      unpriced: t(
        "databaseHosting.plans.unpriced",
      ),
      grow: t(
        "databaseHosting.plans.grow",
      ),
      money: (cents: number) => format.money(cents),
    },
    included: {
      title: t("databaseHosting.included.title"),
      items: [
        [
          t("databaseHosting.included.backups.name"),
          t(
            "databaseHosting.included.backups.text",
          ),
        ],
        [
          t("databaseHosting.included.restore.name"),
          t(
            "databaseHosting.included.restore.text",
          ),
        ],
        [
          t("databaseHosting.included.tested.name"),
          t(
            "databaseHosting.included.tested.text",
          ),
        ],
        [
          t("databaseHosting.included.private.name"),
          t(
            "databaseHosting.included.private.text",
          ),
        ],
        [
          t("databaseHosting.included.public.name"),
          t(
            "databaseHosting.included.public.text",
          ),
        ],
        [
          t("databaseHosting.included.connection.name"),
          t(
            "databaseHosting.included.connection.text",
          ),
        ],
        [
          t("databaseHosting.included.live.name"),
          t(
            "databaseHosting.included.live.text",
          ),
        ],
      ] as [name: string, text: string][],
    },
    start: {
      title: t(
        "databaseHosting.start.title",
      ),
      steps: [
        [
          t("databaseHosting.start.account.title"),
          t(
            "databaseHosting.start.account.text",
          ),
        ],
        [
          t("databaseHosting.start.size.title"),
          t(
            "databaseHosting.start.size.text",
          ),
        ],
        [
          t("databaseHosting.start.connect.title"),
          t(
            "databaseHosting.start.connect.text",
          ),
        ],
      ] as [title: string, text: string][],
    },
    agent: {
      title: t("databaseHosting.agent.title"),
      text: t(
        "databaseHosting.agent.text",
      ),
      password: t(
        "databaseHosting.agent.password",
      ),
      addLabel: t("databaseHosting.agent.addLabel"),
      promptLabel: t("databaseHosting.agent.promptLabel"),
      prompt: t(
        "databaseHosting.agent.prompt",
      ),
      toolsLabel: t(
        "databaseHosting.agent.toolsLabel",
      ),
      tools: AGENT_TOOLS,
    },
    closing: {
      title: t("databaseHosting.closing.title"),
      priced: (cents: number) =>
        t(
          "databaseHosting.closing.priced",
          { price: format.money(cents) },
        ),
      unpriced: t(
        "databaseHosting.closing.unpriced",
      ),
    },
    copy: {
      command: t("databaseHosting.copy.command"),
      prompt: t("databaseHosting.copy.prompt"),
    },
  };
}

export function useDatabaseHostingText() {
  return databaseHostingText(useT(), useFormat());
}
