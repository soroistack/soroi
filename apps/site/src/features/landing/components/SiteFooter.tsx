import { brand } from "~/features/brand/brand";
import { BrandMark } from "~/features/brand/components/BrandMark";

export function SiteFooter() {
  return (
    <footer className="border-line text-fg-subtle flex flex-wrap items-center justify-between gap-4 border-t pt-6 text-sm">
      <span className="flex items-center gap-2">
        <BrandMark className="size-4" />
        {brand.name}. Dev tools under one login.
      </span>
      <span className="flex gap-5">
        <a href="#apps" className="hover:text-fg">
          Apps
        </a>
        <a href={brand.signInHref} className="hover:text-fg">
          Log in
        </a>
      </span>
    </footer>
  );
}
