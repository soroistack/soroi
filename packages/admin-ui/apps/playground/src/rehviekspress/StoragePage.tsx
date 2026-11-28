import { useState } from "react";
import {
  Badge,
  Card,
  Code,
  DataTable,
  DonutChart,
  FilterSelect,
  Meter,
  Page,
  PageHeader,
  SearchInput,
  toast,
} from "@kaarel/admin-ui";
import { Bell, Printer } from "lucide-react";

const shelves = ["A", "B", "C", "D"];
const names = ["Mart Tamm", "Kertu Lõhmus", "Siim Kallas", "Anneli Ots", "Liisa Pärn", "Rasmus Kuusk", "Merike Raud", "Tõnis Vares", "Helena Saar", "Joosep Kask", "Eva Lepik", "Priit Mägi"];

// Values derive from the index, so every load shows the same rows.
const stored = names.map((name, index) => ({
  id: `s${index}`,
  name,
  plate: `${100 + index * 37} ${["MKL", "BRT", "TTA", "BCD", "LMN", "PRS"][index % 6]}`,
  tires: ["Nokian Hakkapeliitta R5", "Michelin Primacy 4", "Continental WinterContact", "Bridgestone Turanza"][index % 4],
  season: index % 3 === 0 ? "Suvi" : "Talv",
  shelf: `${shelves[index % 4]}-${String((index * 7) % 30 + 1).padStart(2, "0")}`,
  since: `${(index % 27) + 1}.04.2026`,
  changed: index % 4 !== 0,
}));

export function StoragePage() {
  const [query, setQuery] = useState("");
  const [season, setSeason] = useState("all");
  const needle = query.trim().toLowerCase();
  const rows = stored.filter(
    (row) =>
      (season === "all" || row.season === season) &&
      (!needle || `${row.name} ${row.plate} ${row.shelf}`.toLowerCase().includes(needle)),
  );

  return (
    <Page>
      <PageHeader title="Rehvihoidla" description="312 komplekti 4 riiulis" />
      <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Card title="Täituvus">
          <div className="flex flex-col gap-4">
            {shelves.map((shelf, index) => (
              <Meter key={shelf} label={`Riiul ${shelf}`} value={[92, 88, 71, 61][index] ?? 0} max={100} tone={index < 2 ? "warning" : "accent"} />
            ))}
          </div>
        </Card>
        <Card title="Hooaeg">
          <DonutChart
            centerValue="312"
            centerLabel="komplekti"
            segments={[
              { label: "Suverehvid hoiul", value: 188, tone: "warning" },
              { label: "Talverehvid hoiul", value: 100, tone: "info" },
              { label: "Ootab väljastamist", value: 24, tone: "accent" },
            ]}
          />
        </Card>
        <Card title="Hooaja vahetus" className="md:col-span-2 xl:col-span-1">
          <div className="flex flex-col gap-4">
            <Meter label="Vahetatud" value={188} max={312} detail="188 / 312" tone="success" />
            <Meter label="Broneeritud" value={64} max={312} detail="64 / 312" tone="info" />
            <Meter label="Broneerimata" value={60} max={312} detail="60 klienti" tone="danger" />
          </div>
        </Card>
      </div>
      <DataTable
        caption="Hoiul olevad rehvid"
        rows={rows}
        getRowId={(row) => row.id}
        pagination={{ pageSize: 8 }}
        columnToggle
        defaultSort={{ columnId: "shelf", direction: "asc" }}
        bulkActions={[
          { label: "Saada meeldetuletus", icon: Bell, tone: "primary", onClick: (ids) => toast.success(`${ids.length} meeldetuletust saadetud`) },
          { label: "Prindi sildid", icon: Printer, onClick: (ids) => toast(`${ids.length} silti`) },
        ]}
        toolbar={
          <>
            <SearchInput value={query} onValueChange={setQuery} placeholder="Nimi, number või riiul" />
            <FilterSelect
              label="Hooaeg"
              value={season}
              onValueChange={setSeason}
              options={[
                { value: "all", label: "Kõik" },
                { value: "Talv", label: "Talv" },
                { value: "Suvi", label: "Suvi" },
              ]}
            />
          </>
        }
        columns={[
          { id: "shelf", header: "Riiul", cell: (row) => row.shelf, sortValue: (row) => row.shelf, mono: true, mobile: "meta" },
          { id: "name", header: "Klient", cell: (row) => row.name, sortValue: (row) => row.name, mobile: "title" },
          { id: "plate", header: "Number", cell: (row) => <Code variant="chip">{row.plate}</Code> },
          { id: "tires", header: "Rehvid", cell: (row) => row.tires, hideBelow: "lg" },
          { id: "season", header: "Hooaeg", cell: (row) => <Badge tone={row.season === "Talv" ? "info" : "warning"} dot={false}>{row.season}</Badge> },
          { id: "since", header: "Hoiul alates", cell: (row) => row.since, mono: true, hideBelow: "xl" },
          { id: "changed", header: "Vahetus", cell: (row) => (row.changed ? <Badge tone="success">Tehtud</Badge> : <Badge tone="neutral">Ootel</Badge>) },
        ]}
      />
    </Page>
  );
}
