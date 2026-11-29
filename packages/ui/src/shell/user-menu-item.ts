import type { ComponentType } from "react";

/** An app's own entry in the avatar menu. `href` opens a URL, `onSelect` runs app code (router navigation). */
export type UserMenuItem = {
  label: string;
  icon?: ComponentType<{ className?: string }>;
  href?: string;
  onSelect?: () => void;
};
