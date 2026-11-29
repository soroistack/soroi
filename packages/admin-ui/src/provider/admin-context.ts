import type { ComponentType, ReactNode } from "react";
import { createContext, useContext } from "react";

export interface AdminLinkComponentProps {
  href: string;
  className?: string;
  children?: ReactNode;
  "aria-current"?: "page";
  onClick?: () => void;
  // Marks the link that a click on its DataTable row follows.
  "data-row-link"?: boolean;
}

export interface AdminContextValue {
  // Renders every link in the package. Pass the router's Link here; the default is a plain <a>.
  linkComponent?: ComponentType<AdminLinkComponentProps>;
  // Marks nav items and tabs as active. The default compares href with location.pathname.
  isActive?: (href: string) => boolean;
  // Client-side navigation for the command palette. The default does a full page load.
  navigate?: (href: string) => void;
}

export const AdminContext = createContext<AdminContextValue>({});

export function useAdmin() {
  return useContext(AdminContext);
}
