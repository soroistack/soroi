import { useState } from "react";
import {
  ActivityLog,
  Badge,
  Button,
  Card,
  Code,
  DataTable,
  DetailList,
  Page,
  PageHeader,
  PageTabs,
  SplitLayout,
  Toggle,
  toast,
} from "@kaarel/admin-ui";
import { Pencil, Plus } from "lucide-react";
import { bookingStatuses, euros } from "./bookings-data";
import { cars, customer, history, tireSets } from "./customer-data";
import { rehvi } from "./rehvi-paths";

export function CustomerPage() {
  const [tab, setTab] = useState("overview");
  const [marketing, setMarketing] = useState(customer.marketing);

  return (
    <Page>
      <PageHeader
        back={{ href: rehvi("kliendid"), label: "Kliendid" }}
        title={customer.name}
        status={<Badge tone="info">Hoiustaja</Badge>}
        description={`Klient alates ${customer.since} · 3 visiiti · 218 € kokku`}
        actions={
          <>
            <Button icon={Pencil} onClick={() => toast("Muutmise vorm")}>Muuda</Button>
            <Button variant="primary" icon={Plus} href={rehvi("broneeringud/uus")}>Uus broneering</Button>
          </>
        }
      />
      <PageTabs
        value={tab}
        onValueChange={setTab}
        tabs={[
          { value: "overview", label: "Ülevaade" },
          { value: "invoices", label: "Arved", count: 2 },
          { value: "messages", label: "Sõnumid", count: 9 },
          { value: "events", label: "Sündmused" },
        ]}
      />
      <SplitLayout
        aside={
          <>
            <Card title="Kontakt">
              <DetailList
                layout="grid"
                columns={1}
                items={[
                  { label: "Telefon", value: <span className="font-mono">{customer.phone}</span> },
                  { label: "E-post", value: customer.email },
                  { label: "Aadress", value: customer.address, emphasis: true },
                ]}
              />
              <div className="border-line mt-5 border-t pt-4">
                <Toggle checked={marketing} onCheckedChange={setMarketing} label="Uudiskiri" description="Hooaja meeldetuletused e-postiga" />
              </div>
            </Card>
            <Card title="Kommentaarid" action={<Button variant="link" onClick={() => toast("Kommentaari vorm")}>Lisa</Button>}>
              <ActivityLog
                items={[
                  { id: "c1", title: "Kaarel Õun", meta: "21.10.2026", note: "Tagumine parem rehv kulunud, soovitasin uusi kevadeks.", tone: "accent" },
                  { id: "c2", title: "Klient helistas", meta: "18.04.2026", note: "Eelistab hommikusi aegu." },
                ]}
              />
            </Card>
          </>
        }
      >
        <Card title="Autod" flush action={<Button variant="link" onClick={() => toast("Auto vorm")}>Lisa auto</Button>}>
          <DataTable
            variant="plain"
            caption="Autod"
            rows={cars}
            getRowId={(car) => car.id}
            columns={[
              { id: "plate", header: "Number", cell: (car) => <Code variant="chip">{car.plate}</Code>, mobile: "title" },
              { id: "model", header: "Mudel", cell: (car) => `${car.model}, ${car.year}` },
              { id: "torque", header: "Pingutus", cell: (car) => car.torque, mono: true },
              { id: "pressure", header: "Rõhk ees / taga", cell: (car) => car.pressure, mono: true },
            ]}
          />
        </Card>
        <Card title="Rehvikomplektid" flush action={<Button variant="link" onClick={() => toast("Rehvide vorm")}>Lisa komplekt</Button>}>
          <DataTable
            variant="plain"
            caption="Rehvikomplektid"
            rows={tireSets}
            getRowId={(set) => set.id}
            rowActions={() => [
              { label: "Muuda", icon: Pencil, onSelect: () => toast("Muuda komplekti") },
              { label: "Pakkumine uutele", href: rehvi("rehvipakkumised") },
            ]}
            columns={[
              { id: "description", header: "Rehvid", cell: (set) => set.description, mobile: "title" },
              { id: "season", header: "Hooaeg", cell: (set) => <Badge tone={set.season === "Talv" ? "info" : "warning"} dot={false}>{set.season}</Badge>, mobile: "meta" },
              { id: "plate", header: "Auto", cell: (set) => <Code>{set.plate}</Code> },
              { id: "tread", header: "Muster", cell: (set) => set.tread, mono: true },
              { id: "location", header: "Asukoht", cell: (set) => (set.status === "stored" ? set.location : "Autos") },
            ]}
          />
        </Card>
        <Card title="Visiidid" flush>
          <DataTable
            variant="plain"
            caption="Visiidid"
            rows={history}
            getRowId={(visit) => visit.id}
            rowHref={() => rehvi("broneeringud/b2")}
            columns={[
              { id: "date", header: "Kuupäev", cell: (visit) => visit.date, mono: true },
              { id: "service", header: "Teenus", cell: (visit) => visit.service, mobile: "title" },
              { id: "plate", header: "Auto", cell: (visit) => <Code>{visit.plate}</Code> },
              { id: "price", header: "Hind", cell: (visit) => euros.format(visit.priceCents / 100), align: "end" },
              {
                id: "status",
                header: "Staatus",
                cell: (visit) => {
                  const status = bookingStatuses[visit.status];
                  return <Badge tone={status.tone}>{status.label}</Badge>;
                },
                mobile: "meta",
              },
            ]}
          />
        </Card>
      </SplitLayout>
    </Page>
  );
}
