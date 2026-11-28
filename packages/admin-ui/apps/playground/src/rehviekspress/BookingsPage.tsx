import { useState } from "react";
import {
  Button,
  DataTable,
  FilterSelect,
  Page,
  PageHeader,
  PageTabs,
  SearchInput,
  SegmentedControl,
  toast,
} from "@kaarel/admin-ui";
import { Ban, Check, MessageSquare, Plus } from "lucide-react";
import { bookingColumns } from "./bookings-columns";
import { bookings, dayTitles, euros } from "./bookings-data";
import { rehvi } from "./rehvi-paths";

export function BookingsPage() {
  const [tab, setTab] = useState("upcoming");
  const [query, setQuery] = useState("");
  const [place, setPlace] = useState("all");
  const [order, setOrder] = useState("next");
  const [view, setView] = useState("list");

  const needle = query.trim().toLowerCase();
  const rows = bookings.filter(
    (booking) =>
      (place === "all" ||
        (place === "workshop") === booking.address.startsWith("Töökoda")) &&
      (!needle ||
        `${booking.name} ${booking.plate} ${booking.phone}`.toLowerCase().includes(needle)),
  );

  return (
    <Page>
      <PageHeader
        title="Broneeringud"
        actions={
          <Button variant="primary" icon={Plus} href={rehvi("broneeringud/uus")}>
            Uus broneering
          </Button>
        }
      />
      <PageTabs
        value={tab}
        onValueChange={setTab}
        tabs={[
          { value: "upcoming", label: "Tulevased", count: 19 },
          { value: "waiting", label: "Ootel" },
          { value: "workshop", label: "Töökojas" },
          { value: "past", label: "Möödunud" },
          { value: "cancelled", label: "Tühistatud" },
        ]}
      />
      <DataTable
        caption="Broneeringud"
        columns={bookingColumns}
        rows={rows}
        getRowId={(booking) => booking.id}
        rowHref={(booking) => rehvi(`broneeringud/${booking.id}`)}
        rowTone={(booking) =>
          booking.status === "next"
            ? "highlight"
            : booking.status === "cancelled"
              ? "muted"
              : undefined
        }
        grouping={{
          key: (booking) => booking.day,
          header: (day, dayRows) => {
            const active = dayRows.filter((booking) => booking.status !== "cancelled");
            const total = active.reduce((sum, booking) => sum + booking.priceCents, 0);
            return (
              <>
                {dayTitles[day] ?? day}
                <span className="text-fg-subtle font-normal">
                  {" "}
                  · {active.length} tööd · {euros.format(total / 100)}
                </span>
              </>
            );
          },
        }}
        rowActions={(booking) => [
          { label: "Märgi tehtuks", icon: Check, onSelect: () => toast.success(`${booking.plate} tehtud`) },
          { label: "Saada SMS", icon: MessageSquare, onSelect: () => toast(`SMS: ${booking.phone}`) },
          { kind: "separator" },
          { label: "Tühista", icon: Ban, tone: "danger", onSelect: () => toast.error("Tühistatud") },
        ]}
        toolbar={
          <>
            <SearchInput
              value={query}
              onValueChange={setQuery}
              placeholder="Otsi nime, numbri või telefoni järgi"
              className="sm:w-80"
            />
            <FilterSelect
              value={place}
              onValueChange={setPlace}
              options={[
                { value: "all", label: "Kõik kohad" },
                { value: "mobile", label: "Kliendi juures" },
                { value: "workshop", label: "Töökojas" },
              ]}
            />
            <FilterSelect
              value={order}
              onValueChange={setOrder}
              options={[
                { value: "next", label: "Järgmised tööd" },
                { value: "newest", label: "Uuemad enne" },
              ]}
            />
            <div className="ml-auto">
              <SegmentedControl
                label="Vaade"
                value={view}
                onValueChange={setView}
                segments={[
                  { value: "list", label: "Nimekiri" },
                  { value: "calendar", label: "Kalender" },
                  { value: "map", label: "Kaart" },
                ]}
              />
            </div>
          </>
        }
      />
    </Page>
  );
}
