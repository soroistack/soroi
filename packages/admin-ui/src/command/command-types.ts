import type { LucideIcon } from "lucide-react";

export interface CommandItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  // Extra words that match the search, e.g. a customer's e-mail.
  keywords?: string[];
  // Second text at the right, e.g. "Order" or a shortcut.
  hint?: string;
  // Give href to go somewhere, or onSelect to run an action.
  href?: string;
  onSelect?: () => void;
}

export interface CommandGroup {
  label: string;
  items: readonly CommandItem[];
}
