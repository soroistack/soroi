import type { LineItem, RelationOption } from "@kaarel/admin-ui";
import { useState } from "react";
import {
  Button,
  Card,
  DateInput,
  Field,
  FormGrid,
  LineItemsEditor,
  Page,
  PageHeader,
  RelationPicker,
  Select,
  Textarea,
  TextInput,
  toast,
} from "@kaarel/admin-ui";
import { Send } from "lucide-react";
import { rehvi } from "./rehvi-paths";

const customers: RelationOption[] = [
  { id: "c1", label: "Mart Tamm", detail: "mart.tamm@gmail.com" },
  { id: "co1", label: "Northwind OÜ", detail: "Reg. 14123456 · arved@northwind.ee" },
];

const cents = new Intl.NumberFormat("et-EE", { style: "currency", currency: "EUR" });

export function NewInvoicePage() {
  const [customer, setCustomer] = useState<RelationOption | null>(customers[1] ?? null);
  const [items, setItems] = useState<LineItem[]>([
    { id: "1", description: "Rehvivahetus 17″, 487 MKL", quantity: 1, unitPriceCents: 5900 },
    { id: "2", description: "Rehvide hoiustamine, talvehooaeg", quantity: 1, unitPriceCents: 5000 },
    { id: "3", description: "Rehvi parandus", quantity: 2, unitPriceCents: 1500 },
  ]);

  return (
    <Page width="narrow">
      <PageHeader
        back={{ href: rehvi("arved"), label: "Arved" }}
        title="Uus arve"
        actions={
          <>
            <Button onClick={() => toast("Mustand salvestatud")}>Salvesta mustand</Button>
            <Button variant="primary" icon={Send} onClick={() => toast.success("Arve saadetud")}>Saada arve</Button>
          </>
        }
      />
      <Card title="Saaja">
        <FormGrid>
          <Field label="Klient või ettevõte" span="full">
            <RelationPicker options={customers} value={customer} onValueChange={setCustomer} />
          </Field>
          <Field label="Arve kuupäev">
            <DateInput defaultValue="2026-10-30" />
          </Field>
          <Field label="Maksetähtaeg">
            <Select
              defaultValue="7"
              options={[
                { value: "0", label: "Kohe" },
                { value: "7", label: "7 päeva" },
                { value: "14", label: "14 päeva" },
              ]}
            />
          </Field>
          <Field label="Viitenumber" hint="Tühi: arvutatakse arve numbrist">
            <TextInput className="font-mono" />
          </Field>
        </FormGrid>
      </Card>
      <Card title="Read">
        <LineItemsEditor
          items={items}
          onItemsChange={setItems}
          vatRate={24}
          formatMoney={(value) => cents.format(value / 100)}
          labels={{ description: "Kirjeldus", quantity: "Kogus", price: "Hind", add: "Lisa rida", net: "Käibemaksuta", vat: "Käibemaks", total: "Kokku" }}
        />
      </Card>
      <Card title="Märkus arvel">
        <Textarea rows={3} defaultValue="Täname, et valisite Rehviekspressi!" />
      </Card>
    </Page>
  );
}
