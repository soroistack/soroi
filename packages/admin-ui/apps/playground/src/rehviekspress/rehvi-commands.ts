import type { CommandGroup } from "@kaarel/admin-ui";
import { CalendarDays, CalendarRange, FileText, LayoutGrid, Plus, Settings2, User } from "lucide-react";
import { bookings } from "./bookings-data";
import { rehvi } from "./rehvi-paths";

export const rehviCommands: CommandGroup[] = [
  {
    label: "Lehed",
    items: [
      { id: "overview", label: "Ülevaade", icon: LayoutGrid, href: rehvi() },
      { id: "calendar", label: "Kalender", icon: CalendarDays, href: rehvi("kalender") },
      { id: "bookings", label: "Broneeringud", icon: CalendarRange, href: rehvi("broneeringud") },
      { id: "settings", label: "Seaded", icon: Settings2, href: rehvi("seaded") },
    ],
  },
  {
    label: "Broneeringud",
    items: bookings.slice(0, 8).map((booking) => ({
      id: booking.id,
      label: `${booking.name} · ${booking.plate}`,
      keywords: [booking.phone, booking.plate.replace(" ", "")],
      hint: booking.time,
      href: rehvi(`broneeringud/${booking.id}`),
    })),
  },
  {
    label: "Kliendid",
    items: [{ id: "c1", label: "Mart Tamm", icon: User, hint: "487 MKL", href: rehvi("kliendid/c1") }],
  },
  {
    label: "Tegevused",
    items: [
      { id: "new-booking", label: "Uus broneering", icon: Plus, href: rehvi("broneeringud/uus") },
      { id: "new-invoice", label: "Uus arve", icon: FileText, href: rehvi("arved/uus") },
    ],
  },
];
