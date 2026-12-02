import { DESKTOP_URL } from "@soroi/suite";
import { brand } from "~/features/brand/brand";
import { BrandMark } from "~/features/brand/components/BrandMark";
import { buttonClasses } from "~/ui/button-classes";

export function SiteHeader() {
  return (
    <header className="border-line bg-canvas/80 sticky top-0 z-10 border-b backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-4 sm:px-8">
        <a href="/" className="flex items-center gap-2.5">
          <BrandMark className="size-5" />
          <span className="font-display text-lg font-medium tracking-tight">
            {brand.name}
          </span>
        </a>
        <nav className="text-fg-muted hidden gap-6 text-sm sm:flex">
          <a href="#apps" className="hover:text-fg">
            Apps
          </a>
          <a href="#together" className="hover:text-fg">
            How it fits
          </a>
          <a href="#open-source" className="hover:text-fg">
            Open source
          </a>
          <a href={DESKTOP_URL} className="hover:text-fg">
            Desktop apps
          </a>
          <a href="#plans" className="hover:text-fg">
            Plans
          </a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <a href={brand.signInHref} className={buttonClasses("primary")}>
            Sign in
          </a>
        </div>
      </div>
    </header>
  );
}
