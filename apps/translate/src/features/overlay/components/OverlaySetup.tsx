import { SettingsSection } from "~/features/projects/components/SettingsSection";
import { CodeBlock } from "~/ui/CodeBlock";

export function OverlaySetup({
  baseUrl,
  slug,
}: {
  baseUrl: string;
  slug: string;
}) {
  const tag = `<script src="${baseUrl}/overlay.js" data-project="${slug}" defer></script>`;
  const tagged = `<button data-copydeck-key="checkout.pay_button">{t("checkout.pay_button")}</button>`;

  return (
    <SettingsSection
      title="In-app editor"
      description="Let people change texts right in your app on dev and staging. They click a text, change it and say why. The change shows here with their name, and the next translate pull brings it to the repo."
    >
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Add one tag to dev and staging</h3>
        <CodeBlock code={tag} label="script tag" />
        <p className="text-caption text-fg-subtle">
          Never on production. The page language comes from{" "}
          <code className="font-mono">{"<html lang>"}</code>, or from{" "}
          <code className="font-mono">data-locale</code> on the tag.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">How it finds texts</h3>
        <p className="text-caption text-fg-muted">
          It matches the texts on the page with this project's texts, including
          ones with placeholders like {"{name}"}. When two keys share a text, it
          asks which one. To skip the guess, tag the element:
        </p>
        <CodeBlock code={tagged} label="tagged element" />
      </div>
    </SettingsSection>
  );
}
