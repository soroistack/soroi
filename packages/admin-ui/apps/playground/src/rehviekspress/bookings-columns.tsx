import type { Column } from "@kaarel/admin-ui";
import type { Booking } from "./bookings-data";
import { Badge, Code } from "@kaarel/admin-ui";
import { bookingStatuses, euros } from "./bookings-data";

export const bookingColumns: Column<Booking>[] = [
  { id: "time", header: "Aeg", cell: (booking) => booking.time, mono: true, hideable: false },
  { id: "name", header: "Nimi", cell: (booking) => <span className="font-medium">{booking.name}</span>, mobile: "title" },
  { id: "phone", header: "Telefon", cell: (booking) => booking.phone, mono: true, hideBelow: "xl" },
  { id: "plate", header: "Number", cell: (booking) => <Code variant="chip">{booking.plate}</Code> },
  { id: "service", header: "Teenus", cell: (booking) => booking.service, hideBelow: "lg" },
  { id: "address", header: "Aadress", cell: (booking) => booking.address, hideBelow: "xl", className: "text-fg-muted" },
  {
    id: "price",
    header: "Hind",
    cell: (booking) => euros.format(booking.priceCents / 100),
    align: "end",
    className: "tabular-nums",
  },
  {
    id: "status",
    header: "Staatus",
    cell: (booking) => {
      const status = bookingStatuses[booking.status];
      return <Badge tone={status.tone}>{status.label}</Badge>;
    },
    mobile: "meta",
  },
];
