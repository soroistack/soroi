import { useState } from "react";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  DataTable,
  Field,
  FormGrid,
  Modal,
  Page,
  PageHeader,
  PersonCell,
  Section,
  Select,
  TextInput,
  Toggle,
  toast,
} from "@kaarel/admin-ui";
import { Plus, ShieldCheck, Trash2 } from "lucide-react";

const users = [
  { id: "u1", name: "Kaarel Õun", email: "kaarel@rehviekspress.ee", role: "Omanik", lastSeen: "Praegu" },
  { id: "u2", name: "Andres Mägi", email: "andres@rehviekspress.ee", role: "Mehaanik", lastSeen: "Täna 09:12" },
  { id: "u3", name: "Kati Lepp", email: "kati@rehviekspress.ee", role: "Klienditugi", lastSeen: "Eile" },
];

const permissions = [
  "Broneeringute vaatamine",
  "Broneeringute muutmine",
  "Klientide vaatamine",
  "Arvete haldus",
  "E-kirjade saatmine",
  "Seaded",
];

export function SettingsPage() {
  const [roleOpen, setRoleOpen] = useState(false);
  const [granted, setGranted] = useState(permissions.slice(0, 3));

  return (
    <Page width="narrow">
      <PageHeader title="Seaded" />

      <Section layout="side" title="Broneerimine" description="Mis kliendile veebis paistab.">
        <Card>
          <div className="flex flex-col gap-5">
            <FormGrid>
              <Field label="Esimene aeg">
                <Select defaultValue="09" options={[{ value: "08", label: "08:00" }, { value: "09", label: "09:00" }, { value: "10", label: "10:00" }]} />
              </Field>
              <Field label="Viimane aeg">
                <Select defaultValue="20" options={[{ value: "18", label: "18:00" }, { value: "19", label: "19:00" }, { value: "20", label: "20:00" }]} />
              </Field>
              <Field label="Minimaalne etteteatamine" hint="Lühem aeg ainult telefoni teel">
                <TextInput type="number" defaultValue={3} suffix="tundi" />
              </Field>
            </FormGrid>
            <Toggle defaultChecked label="Veebibroneerimine avatud" description="Kinni: leht näitab telefoninumbrit" />
          </div>
        </Card>
      </Section>

      <Section
        layout="side"
        title="Kasutajad"
        description="Kes pääseb haldusesse ja mida näeb."
        action={<Button size="sm" icon={Plus} onClick={() => toast("Kutse vorm")}>Kutsu</Button>}
      >
        <Card flush>
          <DataTable
            variant="plain"
            caption="Kasutajad"
            rows={users}
            getRowId={(user) => user.id}
            rowActions={(user) => [
              { label: "Muuda õigusi", icon: ShieldCheck, onSelect: () => setRoleOpen(true) },
              { kind: "separator" },
              { label: "Eemalda", icon: Trash2, tone: "danger", disabled: user.role === "Omanik", onSelect: () => toast.error(`${user.name} eemaldatud`) },
            ]}
            columns={[
              { id: "name", header: "Nimi", cell: (user) => <PersonCell name={user.name} detail={user.email} />, mobile: "title" },
              { id: "role", header: "Roll", cell: (user) => <Badge tone={user.role === "Omanik" ? "accent" : "neutral"} dot={false}>{user.role}</Badge>, mobile: "meta" },
              { id: "lastSeen", header: "Viimati", cell: (user) => user.lastSeen },
            ]}
          />
        </Card>
      </Section>

      <Section layout="side" title="MCP" description="AI-assistendid, kes näevad broneeringuid.">
        <Card>
          <div className="flex flex-col gap-4">
            <Toggle defaultChecked label="MCP server lubatud" description="https://rehviekspress.ee/mcp" />
            <Button className="self-start" onClick={() => toast.success("Uus võti loodud")}>Loo uus võti</Button>
          </div>
        </Card>
      </Section>

      <Modal
        open={roleOpen}
        onOpenChange={setRoleOpen}
        title="Roll: Mehaanik"
        description="Muudatus kehtib kõigile selle rolliga kasutajatele."
        footer={
          <>
            <Button onClick={() => setRoleOpen(false)}>Loobu</Button>
            <Button
              variant="primary"
              onClick={() => {
                setRoleOpen(false);
                toast.success("Õigused salvestatud");
              }}
            >
              Salvesta
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {permissions.map((permission) => (
            <Checkbox
              key={permission}
              label={permission}
              checked={granted.includes(permission)}
              onCheckedChange={(checked) =>
                setGranted((current) => (checked ? [...current, permission] : current.filter((item) => item !== permission)))
              }
            />
          ))}
        </div>
      </Modal>
    </Page>
  );
}
