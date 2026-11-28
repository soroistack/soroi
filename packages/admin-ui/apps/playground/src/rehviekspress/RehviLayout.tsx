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
  useCommandShortcut,
} from "@kaarel/admin-ui";
import { Outlet } from "@tanstack/react-router";
import {
  Archive,
  Ban,
  Bike,
  Briefcase,
  CalendarDays,
  CalendarRange,
  CircleDot,
  FileText,
  History,
  LayoutGrid,
  Mail,
  MessageSquare,
  Percent,
  Settings2,
  ShoppingCart,
  Tag,
  Users,
  UsersRound,
  Wrench,
} from "lucide-react";
import { ThemeMenu } from "../theme/ThemeMenu";
import { rehviCommands } from "./rehvi-commands";
import { rehvi } from "./rehvi-paths";

export function RehviLayout() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const openPalette = useCallback(() => setPaletteOpen(true), []);
  useCommandShortcut(openPalette);

  return (
    <AppShell
      mobileTitle="Rehviekspress"
      sidebar={
        <Sidebar
          brand={<SidebarBrand name="Rehviekspress" subtitle="Haldus" logo="R" href={rehvi()} />}
          search={<SidebarSearch onClick={openPalette} placeholder="Otsi" />}
          footer={<SidebarUser name="Kaarel Õun" role="Omanik" actions={<ThemeMenu />} />}
        >
          <NavItem href={rehvi()} icon={LayoutGrid}>Ülevaade</NavItem>
          <NavItem href={rehvi("kalender")} icon={CalendarDays}>Kalender</NavItem>
          <NavGroup label="Tööd">
            <NavItem href={rehvi("broneeringud")} icon={CalendarRange} count="3 maksmata" countTone="accent">Broneeringud</NavItem>
            <NavItem href={rehvi("tookoda")} icon={Wrench} count="1 uus" countTone="accent">Töökoda</NavItem>
            <NavItem href={rehvi("grupibroneeringud")} icon={UsersRound} count={4}>Grupibroneeringud</NavItem>
            <NavItem href={rehvi("motohotell")} icon={Bike} count={12}>Motohotell</NavItem>
            <NavItem href={rehvi("suletud-ajad")} icon={Ban} count={3}>Suletud ajad</NavItem>
          </NavGroup>
          <NavGroup label="Kliendid">
            <NavItem href={rehvi("kliendid")} icon={Users} count="2 418">Kliendid</NavItem>
            <NavItem href={rehvi("ariparingud")} icon={Briefcase} count={2}>Äripäringud</NavItem>
            <NavItem href={rehvi("rehvihoidla")} icon={Archive} count={312}>Rehvihoidla</NavItem>
          </NavGroup>
          <NavGroup label="Müük">
            <NavItem href={rehvi("rehvid")} icon={CircleDot}>Rehvid</NavItem>
            <NavItem href={rehvi("rehvipakkumised")} icon={Tag} count={6}>Rehvipakkumised</NavItem>
            <NavItem href={rehvi("poe-tellimused")} icon={ShoppingCart} count="2 uut" countTone="accent">Poe tellimused</NavItem>
            <NavItem href={rehvi("arved")} icon={FileText}>Arved</NavItem>
            <NavItem href={rehvi("sooduskoodid")} icon={Percent}>Sooduskoodid</NavItem>
          </NavGroup>
          <NavGroup label="Suhtlus">
            <NavItem href={rehvi("suhtlus")} icon={MessageSquare}>Suhtlus</NavItem>
            <NavItem href={rehvi("meililist")} icon={Mail}>Meililist</NavItem>
          </NavGroup>
          <NavGroup label="Süsteem">
            <NavItem href={rehvi("sundmused")} icon={History}>Sündmused</NavItem>
            <NavItem href={rehvi("seaded")} icon={Settings2}>Seaded</NavItem>
          </NavGroup>
        </Sidebar>
      }
    >
      <Outlet />
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        placeholder="Otsi klienti, numbrit või lehte"
        groups={rehviCommands}
      />
    </AppShell>
  );
}
