import { ChevronRight } from "lucide-react";
import { useT } from "~/features/i18n/use-t";
import { GlassPanel } from "~/ui/GlassPanel";

const NEEDS = [
  {
    title: "apps.appRequirements.build",
    text: "apps.appRequirements.aDockerfileOrA",
  },
  {
    title: "apps.appRequirements.port",
    text: "apps.appRequirements.setThePortYour",
  },
  {
    title: "apps.appRequirements.files",
    text: "apps.appRequirements.eachDeployReplacesThe",
  },
] as const;

export function AppRequirements() {
  const t = useT();
  return (
    <GlassPanel className="p-5 sm:p-6">
      <details open className="group">
        <summary className="text-fg flex cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
          <ChevronRight
            aria-hidden
            className="text-fg-subtle size-4 transition-transform duration-200 group-open:rotate-90"
          />
          {t("apps.appRequirements.whatYourAppNeeds")}
        </summary>
        <dl className="mt-4 flex flex-col gap-3">
          {NEEDS.map((need) => (
            <div key={need.title} className="flex flex-col gap-0.5">
              <dt className="text-fg text-sm">{t(need.title)}</dt>
              <dd className="text-fg-muted text-sm">{t(need.text)}</dd>
            </div>
          ))}
        </dl>
      </details>
    </GlassPanel>
  );
}
