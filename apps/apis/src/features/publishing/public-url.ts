import { appUrl } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function publicUrl(slug: string) {
  return appUrl("apis", SOROI_DOMAIN, `/${slug}`);
}
