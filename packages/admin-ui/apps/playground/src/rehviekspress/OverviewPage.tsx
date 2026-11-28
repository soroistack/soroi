import {
  BarChart,
  BarList,
  Button,
  Card,
  DonutChart,
  ItemList,
  LineChart,
  Meter,
  MetricCard,
  Notice,
  Page,
  PageHeader,
  Section,
  toast,
} from "@kaarel/admin-ui";
import { Check, Plus, UserX } from "lucide-react";
import { bookings, euros } from "./bookings-data";
import {
  areas,
  bookingsPerDay,
  forecastDays,
  nightTemps,
  revenueLastYear,
  revenueThisYear,
  serviceMix,
  weekdayLoad,
  weeks,
} from "./overview-data";
import { rehvi } from "./rehvi-paths";

const today = bookings.filter((booking) => booking.day === "2026-10-30");

export function OverviewPage() {
  return (
    <Page>
      <PageHeader
        title="Ülevaade"
        description="Reede, 30. oktoober · hooaja tipp, 6 tööd täna"
        actions={
          <Button variant="primary" icon={Plus} href={rehvi("broneeringud/uus")}>
            Uus broneering
          </Button>
        }
      />

      <Notice
        tone="warning"
        title="Öökülmad alates 6. novembrist"
        action={<Button size="sm" href={rehvi("kalender")}>Ava kalender</Button>}
      >
        Järgmise nädala vabad ajad täituvad tavaliselt 2 päevaga. Kaalu laupäeva lisaaegu.
      </Notice>

      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        <MetricCard label="Käive, oktoober" value="28 950 €" change={{ value: "14,2%", direction: "up" }} comparison="vs oktoober 2025" trend={revenueThisYear} />
        <MetricCard label="Tööd, oktoober" value="512" change={{ value: "9,8%", direction: "up" }} comparison="vs oktoober 2025" trend={bookingsPerDay} />
        <MetricCard label="Keskmine töö" value="56,50 €" change={{ value: "1,6%", direction: "down" }} comparison="vs oktoober 2025" trend={[58, 57, 57, 56, 57, 56, 56]} />
        <MetricCard label="Ei ilmunud" value="1,4%" change={{ value: "0,3 pp", direction: "down", good: true }} comparison="7 tööd 512st" trend={[2.1, 1.9, 1.8, 1.6, 1.5, 1.4]} />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-3">
        <Card title="Täna" className="xl:col-span-1" action={<Button variant="link" href={rehvi("kalender")}>Kalender</Button>} flush>
          <ItemList
            className="p-2"
            items={today.map((booking) => ({
              id: booking.id,
              leading: booking.time,
              title: booking.name,
              detail: `${booking.plate} · ${booking.address}`,
              href: rehvi(`broneeringud/${booking.id}`),
              tone: booking.status === "next" ? "current" : booking.status === "done" ? "done" : booking.status === "cancelled" ? "muted" : undefined,
            }))}
          />
        </Card>

        <Card title="Käive nädalate kaupa" className="xl:col-span-2" action={<span className="text-fg-subtle text-sm">2026 vs 2025</span>}>
          <LineChart
            labels={weeks}
            axisLabels={["September", "Oktoober", "November"]}
            formatValue={(value) => euros.format(value)}
            series={[
              { label: "2026", values: revenueThisYear, tone: "accent", area: true },
              { label: "2025", values: revenueLastYear, tone: "neutral", dashed: true },
            ]}
          />
        </Card>
      </div>

      <Section title="Vajab tähelepanu" description="Tehtud tööd, mis on veel lõpetamata.">
        <Card flush>
          <ItemList
            className="p-2"
            items={[
              {
                id: "todo1",
                title: "Kertu Lõhmus · 123 BRT",
                detail: "Tehtud 09:00 · makse puudu, 49 €",
                href: rehvi("broneeringud/b1"),
                actions: (
                  <>
                    <Button size="sm" icon={Check} onClick={() => toast.success("Märgitud makstuks")}>Makstud</Button>
                    <Button size="sm" variant="ghost" icon={UserX} onClick={() => toast("Märgitud: ei ilmunud")}>Ei ilmunud</Button>
                  </>
                ),
              },
              {
                id: "todo2",
                title: "Helena Saar · 882 SRH",
                detail: "Hoiustamine: rehvid riiulisse panemata",
                href: rehvi("rehvihoidla"),
                actions: <Button size="sm" onClick={() => toast.success("Riiul B-22")}>Määra riiul</Button>,
              },
              {
                id: "todo3",
                title: "Siim Kallas · 902 TTA",
                detail: "Tagasiside kiri saatmata",
                href: rehvi("broneeringud/b3"),
                actions: <Button size="sm" onClick={() => toast.success("Kiri saadetud")}>Saada kiri</Button>,
              },
            ]}
          />
        </Card>
      </Section>

      <div className="grid items-start gap-5 lg:grid-cols-2 2xl:grid-cols-4">
        <Card title="Teenused, oktoober">
          <DonutChart segments={serviceMix} centerValue="861" centerLabel="tööd" />
        </Card>
        <Card title="Piirkonnad">
          <BarList items={areas} formatValue={(value) => euros.format(value)} />
        </Card>
        <Card title="Koormus nädalapäeviti">
          <BarChart
            bars={weekdayLoad.map((day) => ({ label: day.label, value: day.value }))}
            axisLabels={weekdayLoad.map((day) => day.label)}
            formatValue={(value) => `${value} tööd`}
          />
        </Card>
        <Card title="Rehvihoidla" action={<Button variant="link" href={rehvi("rehvihoidla")}>Ava</Button>}>
          <div className="flex flex-col gap-5">
            <Meter label="Riiulid" value={312} max={400} detail="312 / 400 komplekti" />
            <Meter label="Talverehvid väljas" value={188} max={312} detail="188 / 312" tone="info" />
            <Meter label="Vahetamata, hooaeg" value={124} max={312} detail="124 klienti" tone="warning" />
          </div>
        </Card>
      </div>

      <Card title="Öötemperatuur, 14 päeva" action={<span className="text-fg-subtle text-sm">Tallinn</span>}>
        <LineChart
          labels={forecastDays}
          axisLabels={[forecastDays[0] ?? "", forecastDays[7] ?? "", forecastDays[13] ?? ""]}
          formatValue={(value) => `${value} °C`}
          min={-8}
          series={[{ label: "Öö", values: nightTemps, tone: "info", area: true }]}
        />
      </Card>
    </Page>
  );
}
