import type { CardFix } from "~/features/patching/patching";
import type { PatchView } from "~/features/vulnerabilities/vulnerabilities";
import { Dialog } from "@base-ui/react/dialog";
import { useT } from "~/features/i18n/use-t";
import { CardFixSection } from "~/features/patching/components/CardFixSection";
import { AiPromptButton } from "~/features/vulnerabilities/components/AiPromptButton";
import { FixSteps } from "~/features/vulnerabilities/components/FixSteps";
import { PatchCves } from "~/features/vulnerabilities/components/PatchCves";
import { PatchFacts } from "~/features/vulnerabilities/components/PatchFacts";
import { toneLabel } from "~/features/vulnerabilities/vulnerabilities";
import { cn } from "~/ui/class-names";

export function PatchDetails({
  patch,
  fix,
}: {
  patch: PatchView;
  fix: CardFix | undefined;
}) {
  const t = useT();
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <p
          className={cn(
            "text-sm font-medium",
            patch.tone === "critical" ? "text-flare" : "text-danger",
          )}
        >
          {toneLabel(patch.tone)}
        </p>
        <Dialog.Title className="font-display text-fg text-2xl leading-tight font-medium tracking-tight">
          {patch.title}
        </Dialog.Title>
        <p className="text-fg-muted text-sm">
          {patch.watch}, <span className="font-mono text-xs">{patch.id}</span>
          {patch.cveCount > 1
            ? t("vulnerabilities.patchDetails.andMore", {
                count: patch.cveCount - 1,
              })
            : ""}
          {patch.replacesOlder
            ? t("vulnerabilities.patchDetails.replaces", {
                count: patch.replacesOlder,
              })
            : ""}
        </p>
      </div>
      {patch.detail ? (
        <Dialog.Description className="text-fg-muted text-[0.9375rem] leading-relaxed">
          {patch.detail}
        </Dialog.Description>
      ) : null}
      {fix ? <CardFixSection fix={fix} /> : null}
      <PatchFacts patch={patch} />
      <AiPromptButton prompt={patch.aiPrompt} />
      {patch.tabs.length ? <FixSteps tabs={patch.tabs} /> : null}
      <PatchCves patch={patch} />
    </div>
  );
}
