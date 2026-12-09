import { appUrl } from "@soroi/suite/urls";
import { createFileRoute } from "@tanstack/react-router";
import { DatabaseHostingPage } from "~/features/database-hosting/components/DatabaseHostingPage";
import { databaseHostingText } from "~/features/database-hosting/database-hosting-text";
import { createFormat } from "~/features/i18n/format";
import { requestLocale } from "~/features/i18n/request-locale";
import { createTranslator } from "~/features/i18n/translator";
import { getPlanPrices } from "~/features/database-hosting/plan-prices";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// Public: it sells managed databases to people without an account.
export const Route = createFileRoute("/database-hosting")({
  staticData: { shell: false },
  loader: () => getPlanPrices(),
  head: () => {
    const locale = requestLocale();
    const { title, description } = databaseHostingText(
      createTranslator(locale),
      createFormat(locale),
    ).meta;
    const url = appUrl("deploy", SOROI_DOMAIN, "/database-hosting");
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "Soroi" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: RouteComponent,
});

function RouteComponent() {
  return <DatabaseHostingPage prices={Route.useLoaderData()} />;
}
