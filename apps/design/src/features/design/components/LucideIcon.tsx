import type { ComponentProps } from "react";
import { Icon } from "lucide-react";
import { useLucideIcons } from "~/features/design/lucide-icons";

type LucideIconProps = { name: string } & Omit<
  ComponentProps<typeof Icon>,
  "icon" | "iconNode"
>;

export function LucideIcon({ name, ...props }: LucideIconProps) {
  const icon = useLucideIcons()?.[name];
  return icon ? <Icon {...props} icon={icon} /> : null;
}
