import { DESKTOP_URL, STATUS_URL } from "@soroi/suite";
import { brand } from "~/features/brand/brand";
import { BrandMark } from "~/features/brand/components/BrandMark";

export function SiteFooter() {
  return (
    <footer className="border-line text-fg-subtle flex flex-wrap items-center justify-between gap-4 border-t pt-6 text-sm">
      <span className="flex items-center gap-2">
        <BrandMark className="size-4" />
        {brand.name}. All your apps, one login.
      </span>
      <span className="flex gap-5">
        <a href="#apps" className="hover:text-fg">
          Apps
        </a>
        <a href={DESKTOP_URL} className="hover:text-fg">
          Desktop apps
        </a>
        <a href={STATUS_URL} className="hover:text-fg">
          Status
        </a>
        <a href={brand.signInHref} className="hover:text-fg">
          Log in
        </a>
      </span>
    </footer>
  );
}
