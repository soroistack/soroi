import type { ReactNode } from "react";
import type { AdminContextValue } from "./admin-context";
import { AdminContext } from "./admin-context";

type AdminProviderProps = AdminContextValue & { children: ReactNode };

export function AdminProvider({
  linkComponent,
  isActive,
  navigate,
  children,
}: AdminProviderProps) {
  return (
    <AdminContext.Provider value={{ linkComponent, isActive, navigate }}>
      {children}
    </AdminContext.Provider>
  );
}
