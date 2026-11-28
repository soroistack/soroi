import { useCallback, useState } from "react";
import {
  AppShell,
  CommandPalette,
  NavGroup,
  NavItem,
  Sidebar,
  SidebarBrand,
  SidebarSearch,
  SidebarUser,
  toast,
  useCommandShortcut,
} from "@kaarel/admin-ui";
import { Outlet } from "@tanstack/react-router";
import {
  BarChart3,
  Blocks,
  FileText,
  LayoutGrid,
  Settings2,
  ShoppingBag,
  Tag,
  Users,
} from "lucide-react";
import { ThemeMenu } from "../theme/ThemeMenu";
import { acmeCommands } from "./acme-commands";

export function AcmeLayout() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const openPalette = useCallback(() => setPaletteOpen(true), []);
  useCommandShortcut(openPalette);

  return (
    <AppShell
      mobileTitle="Acme"
      sidebar={
        <Sidebar
          brand={<SidebarBrand name="Acme" subtitle="Admin" logo="A" />}
          search={<SidebarSearch onClick={openPalette} />}
          footer={
            <SidebarUser
              name="Kaarel Õun"
              role="Owner"
              actions={<ThemeMenu />}
              onSignOut={() => toast("Signed out (demo)")}
            />
          }
        >
          <NavItem href="/" icon={LayoutGrid}>
            Dashboard
          </NavItem>
          <NavGroup label="Sales">
            <NavItem href="/orders" icon={ShoppingBag} count={12}>
              Orders
            </NavItem>
            <NavItem href="/customers" icon={Users}>
              Customers
            </NavItem>
            <NavItem href="/products" icon={Tag}>
              Products
            </NavItem>
            <NavItem href="/invoices" icon={FileText} count={3}>
              Invoices
            </NavItem>
          </NavGroup>
          <NavGroup label="Insights">
            <NavItem href="/reports" icon={BarChart3}>
              Reports
            </NavItem>
          </NavGroup>
          <NavGroup label="System">
            <NavItem href="/settings" icon={Settings2}>
              Settings
            </NavItem>
            <NavItem href="/components" icon={Blocks}>
              Components
            </NavItem>
          </NavGroup>
        </Sidebar>
      }
    >
      <Outlet />
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        groups={acmeCommands}
      />
    </AppShell>
  );
}
