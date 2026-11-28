import { useState } from "react";
import {
  Button,
  buttonVariants,
  Card,
  Checkbox,
  Code,
  DetailList,
  Page,
  PageHeader,
  SplitLayout,
  Stepper,
  toast,
} from "@kaarel/admin-ui";
import { useParams } from "@tanstack/react-router";
import { ArrowRight, MapPin, Phone } from "lucide-react";
import { bookings } from "./bookings-data";
import { rehvi } from "./rehvi-paths";

const stages = [
  { label: "Enne", description: "Teel kliendi juurde" },
  { label: "Töö", description: "Rehvide vahetus" },
  { label: "Makse", description: "Kaart, sularaha või arve" },
  { label: "Valmis", description: "Kokkuvõte kliendile" },
];

const checklist = [
  "Rattamutrid pingutatud 120 Nm",
  "Rõhk kontrollitud 2,4 / 2,3 bar",
  "Mustri sügavus mõõdetud",
  "Suverehvid autosse laaditud hoiule",
];

export function VisitPage() {
  const { bookingId } = useParams({ strict: false });
  const booking = bookings.find((item) => item.id === bookingId) ?? bookings[1];
  const [stage, setStage] = useState(1);
  const [done, setDone] = useState<string[]>([checklist[0] ?? ""]);

  if (!booking) return null;

  return (
    <Page>
      <PageHeader
        back={{ href: rehvi(`broneeringud/${booking.id}`), label: "Broneering" }}
        title={`Visiit: ${booking.name}`}
        description={`${booking.time} · ${booking.address}`}
        actions={
          <>
            <a href={`tel:${booking.phone.replace(/\s/g, "")}`} className={buttonVariants()}>
              <Phone />
              Helista
            </a>
            <Button icon={MapPin} onClick={() => toast("Avab navigatsiooni")}>Navigeeri</Button>
          </>
        }
      />
      <Card>
        <Stepper steps={stages} current={stage} />
      </Card>
      <SplitLayout
        aside={
          <Card title="Auto">
            <DetailList
              items={[
                { label: "Number", value: <Code variant="chip">{booking.plate}</Code> },
                { label: "Mudel", value: "Škoda Octavia" },
                { label: "Pingutus", value: "120 Nm" },
                { label: "Rõhk ees / taga", value: "2,4 / 2,3 bar" },
                { label: "Hoiul", value: "Riiul B-14" },
              ]}
            />
          </Card>
        }
      >
        <Card title="Kontroll-loend">
          <div className="flex flex-col gap-3.5">
            {checklist.map((item) => (
              <Checkbox
                key={item}
                label={item}
                checked={done.includes(item)}
                onCheckedChange={(checked) =>
                  setDone((current) => (checked ? [...current, item] : current.filter((entry) => entry !== item)))
                }
              />
            ))}
          </div>
        </Card>
        <div className="flex flex-wrap justify-end gap-2">
          <Button disabled={stage === 0} onClick={() => setStage((current) => current - 1)}>Tagasi</Button>
          <Button
            variant="primary"
            icon={ArrowRight}
            disabled={stage === stages.length - 1}
            onClick={() => setStage((current) => current + 1)}
          >
            Järgmine samm
          </Button>
        </div>
      </SplitLayout>
    </Page>
  );
}
