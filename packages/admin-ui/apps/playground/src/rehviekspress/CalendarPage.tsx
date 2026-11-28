import { useState } from "react";
import {
  Badge,
  Button,
  Card,
  ItemList,
  Meter,
  MonthCalendar,
  Page,
  PageHeader,
  SegmentedControl,
} from "@kaarel/admin-ui";
import { Plus } from "lucide-react";
import { bookingStatuses, bookings, dayTitles } from "./bookings-data";
import { rehvi } from "./rehvi-paths";

const monthDays = {
  "2026-10-26": { count: 6, tone: "busy" as const },
  "2026-10-27": { count: 7, tone: "full" as const },
  "2026-10-28": { count: 7, tone: "full" as const },
  "2026-10-29": { count: 6, tone: "busy" as const },
  "2026-10-30": { count: 7, tone: "full" as const },
  "2026-10-31": { count: 3, tone: "busy" as const },
  "2026-11-01": { tone: "closed" as const },
  "2026-11-02": { count: 2, tone: "busy" as const },
  "2026-11-03": { count: 7, tone: "full" as const },
};

export function CalendarPage() {
  const [month, setMonth] = useState("2026-10");
  const [day, setDay] = useState("2026-10-30");
  const [kind, setKind] = useState("van");
  const dayBookings = bookings.filter((booking) => booking.day === day);

  return (
    <Page>
      <PageHeader
        title="Kalender"
        actions={
          <>
            <SegmentedControl
              label="Ressurss"
              value={kind}
              onValueChange={setKind}
              segments={[
                { value: "van", label: "Buss" },
                { value: "workshop", label: "Töökoda" },
              ]}
            />
            <Button variant="primary" icon={Plus} href={rehvi("broneeringud/uus")}>Uus broneering</Button>
          </>
        }
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          <Card>
            <MonthCalendar locale="et-EE" month={month} onMonthChange={setMonth} selected={day} onSelect={setDay} today="2026-10-30" days={monthDays} />
          </Card>
          <Card title="Päeva täituvus">
            <Meter label={dayTitles[day] ?? day} value={dayBookings.length} max={7} detail={`${dayBookings.length} / 7 aega`} />
          </Card>
        </div>
        <Card title={dayTitles[day] ?? day} flush>
          <ItemList
            className="p-2"
            empty={<p className="text-fg-muted p-8 text-center text-sm">Sel päeval ei ole töid.</p>}
            items={dayBookings.map((booking) => {
              const status = bookingStatuses[booking.status];
              return {
                id: booking.id,
                leading: booking.time,
                title: `${booking.name} · ${booking.plate}`,
                detail: `${booking.service} · ${booking.address}`,
                meta: <Badge tone={status.tone}>{status.label}</Badge>,
                href: rehvi(`broneeringud/${booking.id}`),
                tone: booking.status === "next" ? "current" : booking.status === "cancelled" ? "muted" : undefined,
              };
            })}
          />
        </Card>
      </div>
    </Page>
  );
}
