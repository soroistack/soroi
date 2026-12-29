import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import type { Language } from "~/features/languages/language";
import type { ProfileNetwork } from "~/features/social/network";
import { cn, inputClasses } from "@soroi/ui";
import { PostCanvas } from "~/features/designs/components/PostCanvas";
import { formatById } from "~/features/export/formats";
import { SocialMark } from "~/features/social/components/SocialMark";
import { PROFILE_NETWORKS, socialNetworkName } from "~/features/social/network";
import { textLength } from "~/features/social/publish-text";

export function PublishAccount({
  network,
  handle,
  picked,
  text,
  spec,
  copy,
  brand,
  language,
  onPick,
  onText,
}: {
  network: ProfileNetwork;
  handle: string;
  picked: boolean;
  text: string;
  spec: DesignSpec;
  copy: CopyInput | null;
  brand: string;
  language: Language | null;
  onPick: (picked: boolean) => void;
  onText: (text: string) => void;
}) {
  const { formatId, maxText } = PROFILE_NETWORKS[network];
  const format = formatById(formatId);
  const length = textLength(network, text);
  const name = socialNetworkName[network];
  return (
    <li className="flex flex-col gap-4 px-5 py-4">
      <label className="flex cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={picked}
          onChange={(event) => onPick(event.target.checked)}
          className="accent-accent size-4"
        />
        <SocialMark network={network} />
        <span className="min-w-0 truncate font-medium">{handle}</span>
        <span className="text-fg-subtle text-caption">{name}</span>
      </label>
      {picked ? (
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="design-card w-40 shrink-0 self-start">
            <PostCanvas
              spec={spec}
              copy={copy}
              brand={brand}
              language={language}
              width={format.width}
              height={format.height}
              formatId={format.id}
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <textarea
              value={text}
              onChange={(event) => onText(event.target.value)}
              aria-label={`Text for ${name}`}
              maxLength={5000}
              className={cn(
                inputClasses,
                "field-sizing-content min-h-32 w-full resize-none py-2.5",
              )}
            />
            <span
              className={cn(
                "text-caption tabular-nums",
                length > maxText ? "text-danger" : "text-fg-subtle",
              )}
            >
              {length} of {maxText} characters
            </span>
          </div>
        </div>
      ) : null}
    </li>
  );
}
