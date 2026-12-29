import type { CopyInput } from "~/features/copies/copy";
import type { ProfileNetwork } from "~/features/social/network";
import { headlineText } from "~/features/copies/copy";
import { utmLink } from "~/features/export/utm";

// The text next to the picture, ready to edit. Links do not work in an Instagram caption.
export function publishText(
  network: ProfileNetwork,
  post: { title: string; link: string },
  copy: CopyInput | null,
) {
  const link =
    network === "instagram" ? null : utmLink(post.link, network, post.title);
  return [copy ? headlineText(copy.headline) : post.title, copy?.body, link]
    .filter(Boolean)
    .join("\n\n");
}

const X_LINK = 23;

// X counts each link as 23 characters.
export function textLength(network: ProfileNetwork, text: string) {
  const counted =
    network === "x"
      ? text.replace(/https?:\/\/\S+/g, "x".repeat(X_LINK))
      : text;
  return [...counted].length;
}
