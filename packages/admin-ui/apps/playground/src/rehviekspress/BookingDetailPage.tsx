import { useState } from "react";
import {
  ActivityLog,
  Badge,
  Button,
  Card,
  ChoiceCards,
  Code,
  ConfirmDialog,
  CopyButton,
  DataTable,
  DetailList,
  EmptyState,
  IconButton,
  Menu,
  Modal,
  Notice,
  Page,
  PageHeader,
  SplitLayout,
  Textarea,
  Field,
  toast,
} from "@kaarel/admin-ui";
import { useParams } from "@tanstack/react-router";
import { Banknote, Ellipsis, Mail, MailX, Pencil, Receipt, Trash2, Wrench } from "lucide-react";
import { bookingStatuses, bookings, dayTitles, euros } from "./bookings-data";
import { rehvi } from "./rehvi-paths";

const messages = [
  { id: "m1", kind: "SMS", subject: "Meeldetuletus: homme 10:30", sentAt: "29.10 18:00", status: "Kohale toimetatud" },
  { id: "m2", kind: "E-kiri", subject: "Broneeringu kinnitus", sentAt: "21.10 12:14", status: "Avatud" },
];

export function BookingDetailPage() {
  const { bookingId } = useParams({ strict: false });
  const booking = bookings.find((item) => item.id === bookingId);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [payment, setPayment] = useState<"card" | "cash" | "invoice">("card");

  if (!booking) {
    return (
      <Page>
        <EmptyState title="Broneeringut ei leitud" action={<Button href={rehvi("broneeringud")}>Tagasi</Button>} />
      </Page>
    );
  }

  const status = bookingStatuses[booking.status];
  const summary = `${booking.name}, ${booking.time} ${dayTitles[booking.day] ?? booking.day}\n${booking.plate} · ${booking.service}\n${booking.address}\n${booking.phone}`;

  return (
    <Page>
      <PageHeader
        back={{ href: rehvi("broneeringud"), label: "Broneeringud" }}
        title={`${booking.name}, ${booking.time}`}
        status={<Badge tone={status.tone}>{status.label}</Badge>}
        description={`${dayTitles[booking.day] ?? booking.day} · ${booking.service}`}
        actions={
          <>
            <Menu
              trigger={<IconButton icon={Ellipsis} label="Rohkem" variant="secondary" />}
              items={[
                { label: "Visiidi vaade", icon: Wrench, href: rehvi(`broneeringud/${booking.id}/visiit`) },
                { label: "Loo arve", icon: Receipt, href: rehvi("arved/uus") },
                { kind: "separator" },
                { label: "Saada tagasiside kiri", icon: Mail, onSelect: () => toast.success("Kiri saadetud") },
                { label: "Ära saada tagasisidet", icon: MailX, onSelect: () => toast("Tagasiside jäetakse vahele") },
              ]}
            />
            <CopyButton value={summary} label="Kopeeri" copiedLabel="Kopeeritud" />
            <ConfirmDialog
              trigger={<Button icon={Trash2}>Kustuta</Button>}
              title="Kustuta broneering?"
              description="Klient ei saa sellest teadet. Tegevust ei saa tagasi võtta."
              confirmLabel="Kustuta"
              cancelLabel="Loobu"
              tone="danger"
              onConfirm={() => {
                toast.error("Broneering kustutatud");
              }}
            />
            <Button icon={Pencil} onClick={() => toast("Muutmise vorm on sama mis uue broneeringu oma")}>Muuda</Button>
            <Button variant="primary" icon={Banknote} onClick={() => setPaymentOpen(true)}>Märgi makstuks</Button>
          </>
        }
      />

      <Notice
        tone="info"
        title="Kliendil on hoiul 1 komplekt"
        action={<Button size="sm" href={rehvi("kliendid/c1")}>Ava klient</Button>}
      >
        Michelin Primacy 4 205/55 R16, riiul B-14. Too need kaasa.
      </Notice>

      <SplitLayout
        aside={
          <>
            <Card title="Hind">
              <DetailList
                items={[
                  { label: "Rehvivahetus", value: euros.format(booking.priceCents / 100) },
                  { label: "Väljakutse", value: "0 €" },
                  { label: "Soodustus", value: "0 €" },
                  { label: "Kokku", value: euros.format(booking.priceCents / 100), emphasis: true },
                  { label: "Makse", value: <Badge tone="warning">Maksmata</Badge> },
                ]}
              />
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
        <Card title="Broneering">
          <DetailList
            layout="grid"
            items={[
              { label: "Klient", value: booking.name },
              { label: "Telefon", value: <span className="font-mono">{booking.phone}</span> },
              { label: "E-post", value: "mart.tamm@gmail.com" },
              { label: "Number", value: <Code variant="chip">{booking.plate}</Code> },
              { label: "Auto", value: "Škoda Octavia, 2019" },
              { label: "Pingutus / rõhk", value: "120 Nm · 2,4 / 2,3 bar" },
              { label: "Teenus", value: booking.service },
              { label: "Lisateenused", value: "Rehvide hoiustamine" },
              { label: "Aadress", value: booking.address, emphasis: true },
            ]}
          />
        </Card>
        <Card title="Sõnumid" flush>
          <DataTable
            variant="plain"
            caption="Sõnumid"
            rows={messages}
            getRowId={(message) => message.id}
            columns={[
              { id: "kind", header: "Tüüp", cell: (message) => message.kind, mobile: "meta" },
              { id: "subject", header: "Teema", cell: (message) => message.subject, mobile: "title" },
              { id: "sentAt", header: "Saadetud", cell: (message) => message.sentAt },
              { id: "status", header: "Staatus", cell: (message) => <Badge tone="success">{message.status}</Badge> },
            ]}
          />
        </Card>
        <Card title="Sündmused">
          <ActivityLog
            items={[
              { id: "e1", title: "Meeldetuletus saadetud", meta: "29.10 18:00 · automaatne" },
              { id: "e2", title: "Aeg muudetud 09:00 → 10:30", meta: "22.10 09:41 · Kaarel Õun", tone: "accent" },
              { id: "e3", title: "Broneering loodud veebis", meta: "21.10 12:14" },
            ]}
          />
        </Card>
      </SplitLayout>

      <Modal
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
        title="Märgi makstuks"
        description={`${booking.name} · ${euros.format(booking.priceCents / 100)}`}
        footer={
          <>
            <Button onClick={() => setPaymentOpen(false)}>Loobu</Button>
            <Button
              variant="primary"
              onClick={() => {
                setPaymentOpen(false);
                toast.success("Makse salvestatud");
              }}
            >
              Salvesta
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <ChoiceCards
            label="Makseviis"
            columns={1}
            value={payment}
            onValueChange={setPayment}
            options={[
              { value: "card", label: "Kaart", description: "Makseterminal autos" },
              { value: "cash", label: "Sularaha" },
              { value: "invoice", label: "Arve", description: "Saadetakse e-postiga, maksetähtaeg 7 päeva" },
            ]}
          />
          <Field label="Märkus">
            <Textarea rows={2} placeholder="Nähtav ainult töötajatele" />
          </Field>
        </div>
      </Modal>
    </Page>
  );
}
