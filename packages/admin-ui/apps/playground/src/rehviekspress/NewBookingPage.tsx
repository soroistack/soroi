import type { RelationOption } from "@kaarel/admin-ui";
import type { RimSize } from "./booking-form-data";
import { useState } from "react";
import {
  Button,
  Card,
  Checkbox,
  ChoiceCards,
  DetailList,
  Field,
  FormGrid,
  MonthCalendar,
  Page,
  PageHeader,
  QuantityStepper,
  RelationPicker,
  SlotPicker,
  SplitLayout,
  TextInput,
  Toggle,
  toast,
} from "@kaarel/admin-ui";
import { Building2, Truck } from "lucide-react";
import { euros } from "./bookings-data";
import { daySlots, extraServices, rimSizes, slotLabels } from "./booking-form-data";
import { rehvi } from "./rehvi-paths";

const customers: RelationOption[] = [
  { id: "c1", label: "Mart Tamm", detail: "+372 5566 7781 · 487 MKL" },
  { id: "c2", label: "Kertu Lõhmus", detail: "+372 5341 2290 · 123 BRT" },
  { id: "c3", label: "Siim Kallas", detail: "+372 5012 3344 · 902 TTA" },
];

export function NewBookingPage() {
  const [customer, setCustomer] = useState<RelationOption | null>(customers[0] ?? null);
  const [place, setPlace] = useState<"address" | "workshop">("address");
  const [rim, setRim] = useState<RimSize>("kuni-16");
  const [separateRims, setSeparateRims] = useState(false);
  const [repairs, setRepairs] = useState(0);
  const [extras, setExtras] = useState<string[]>(["storage"]);
  const [month, setMonth] = useState("2026-11");
  const [day, setDay] = useState("2026-11-02");
  const [slot, setSlot] = useState<string | null>("13:00");
  const [reminders, setReminders] = useState(true);

  const rimPrice = rimSizes.find((size) => size.value === rim)?.priceCents ?? 0;
  const extraLines = extraServices.filter((service) => extras.includes(service.id));
  const total = rimPrice + repairs * 1500 + extraLines.reduce((sum, service) => sum + service.priceCents, 0);

  return (
    <Page>
      <PageHeader back={{ href: rehvi("broneeringud"), label: "Broneeringud" }} title="Uus broneering" />
      <SplitLayout
        aside={
          <div className="flex flex-col gap-5 xl:sticky xl:top-6">
            <Card title="Hinnang">
              <DetailList
                items={[
                  { label: `Rehvivahetus ${rimSizes.find((size) => size.value === rim)?.label ?? ""}`, value: euros.format(rimPrice / 100) },
                  ...(repairs ? [{ label: `Rehvi parandus × ${repairs}`, value: euros.format((repairs * 1500) / 100) }] : []),
                  ...extraLines.map((service) => ({ label: service.label, value: euros.format(service.priceCents / 100) })),
                  { label: "Kokku", value: euros.format(total / 100), emphasis: true },
                ]}
              />
            </Card>
            <Card>
              <div className="flex flex-col gap-4">
                <Toggle checked={reminders} onCheckedChange={setReminders} label="Saada meeldetuletus" description="SMS päev enne, kell 18:00" />
                <Checkbox defaultChecked label="Saada kinnituskiri" />
                <Button
                  variant="primary"
                  size="lg"
                  disabled={!slot}
                  onClick={() => toast.success(`Broneeritud ${day} ${slot ?? ""}`)}
                >
                  Broneeri {slot ? `${day.slice(8)}.${day.slice(5, 7)} ${slot}` : ""}
                </Button>
              </div>
            </Card>
          </div>
        }
      >
        <Card title="Klient">
          <FormGrid>
            <Field label="Otsi klienti" hint="Nimi, telefon või number" span="full">
              <RelationPicker options={customers} value={customer} onValueChange={setCustomer} />
            </Field>
            <Field label="Number">
              <TextInput defaultValue="487 MKL" className="font-mono uppercase" />
            </Field>
            <Field label="Telefon">
              <TextInput type="tel" defaultValue="+372 5566 7781" />
            </Field>
          </FormGrid>
        </Card>

        <Card title="Teenus">
          <div className="flex flex-col gap-5">
            <ChoiceCards
              label="Koht"
              value={place}
              onValueChange={setPlace}
              options={[
                { value: "address", label: "Kliendi juures", description: "Tallinn ja Harjumaa", icon: Truck },
                { value: "workshop", label: "Töökojas", description: "Aiandi tee 19/1, Viimsi", icon: Building2 },
              ]}
            />
            {place === "address" ? (
              <Field label="Aadress">
                <TextInput defaultValue="Pärnu mnt 102, Tallinn" />
              </Field>
            ) : null}
            <ChoiceCards
              label="Velje suurus"
              columns={4}
              value={rim}
              onValueChange={setRim}
              options={rimSizes.map((size) => ({ value: size.value, label: size.label, detail: euros.format(size.priceCents / 100) }))}
            />
            <Toggle checked={separateRims} onCheckedChange={setSeparateRims} label="Rehvid on eraldi velgedel" description="Ainult rataste vahetus, ilma montaažita" />
            <Field label="Rehvi parandus" hint="15 € rehvi kohta">
              <QuantityStepper value={repairs} max={4} onValueChange={setRepairs} />
            </Field>
            <div className="flex flex-col gap-3">
              <span className="text-sm font-medium">Lisateenused</span>
              <div className="grid gap-3 sm:grid-cols-2">
                {extraServices.map((service) => (
                  <Checkbox
                    key={service.id}
                    label={`${service.label} · ${service.priceCents ? euros.format(service.priceCents / 100) : service.detail}`}
                    checked={extras.includes(service.id)}
                    onCheckedChange={(checked) =>
                      setExtras((current) => (checked ? [...current, service.id] : current.filter((id) => id !== service.id)))
                    }
                  />
                ))}
              </div>
            </div>
          </div>
        </Card>

        <Card title="Aeg">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
            <MonthCalendar
              locale="et-EE"
              month={month}
              onMonthChange={setMonth}
              selected={day}
              today="2026-10-30"
              onSelect={(next) => {
                setDay(next);
                setSlot(null);
              }}
              days={{
                "2026-11-02": { count: 2, tone: "busy" },
                "2026-11-03": { count: 7, tone: "full" },
                "2026-11-04": { count: 5, tone: "busy" },
                "2026-11-05": { count: 7, tone: "full" },
                "2026-11-06": { count: 3, tone: "busy" },
                "2026-11-08": { tone: "closed" },
                "2026-11-15": { tone: "closed" },
              }}
            />
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">Kellaaeg</span>
              <SlotPicker
                slots={daySlots}
                value={slot}
                onValueChange={setSlot}
                selectable={["free", "tight", "taken"]}
                stateLabels={slotLabels}
              />
            </div>
          </div>
        </Card>
      </SplitLayout>
    </Page>
  );
}
