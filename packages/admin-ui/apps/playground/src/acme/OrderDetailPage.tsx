import { useState } from "react";
import {
  ActivityLog,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DetailList,
  EmptyState,
  Field,
  FormGrid,
  IconButton,
  Menu,
  Page,
  PageHeader,
  PageTabs,
  Select,
  SplitLayout,
  TextInput,
  UnsavedChangesBar,
  toast,
} from "@kaarel/admin-ui";
import { useParams } from "@tanstack/react-router";
import { Check, Copy, Ellipsis, Printer, Trash2 } from "lucide-react";
import { OrderItems } from "./OrderItems";
import { money, orderDate, orderStatuses, orders } from "./orders-data";

const initialForm = {
  name: "Jonas Berg",
  email: "jonas@berg.dev",
  phone: "+372 5123 4567",
  company: "Berg Studio OÜ",
  street: "Pärnu mnt 22-4",
  city: "Tallinn",
  postalCode: "10141",
  country: "EE",
};

type Form = typeof initialForm;

const labels: Record<keyof Form, string> = {
  name: "Name",
  email: "Email",
  phone: "Phone",
  company: "Company",
  street: "Street",
  city: "City",
  postalCode: "Postal code",
  country: "Country",
};

export function OrderDetailPage() {
  const { orderId } = useParams({ strict: false });
  const order = orders.find((item) => item.id === orderId);
  const [tab, setTab] = useState("details");
  const [saved, setSaved] = useState(initialForm);
  const [form, setForm] = useState(initialForm);
  const [saving, setSaving] = useState(false);

  if (!order) {
    return (
      <Page>
        <EmptyState
          title="Order not found"
          description={`No order #${orderId ?? ""} in the demo data.`}
          action={<Button href="/orders">Back to orders</Button>}
        />
      </Page>
    );
  }

  const changed = (Object.keys(form) as (keyof Form)[]).filter(
    (key) => form[key] !== saved[key],
  );
  const status = orderStatuses[order.status];
  const vat = Math.round(order.totalCents - order.totalCents / 1.24);
  const set = (key: keyof Form) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  return (
    <Page>
      <PageHeader
        breadcrumbs={[
          { label: "Sales", href: "/" },
          { label: "Orders", href: "/orders" },
          { label: `#${order.id}` },
        ]}
        title={`Order #${order.id}`}
        status={<Badge tone={status.tone}>{status.label}</Badge>}
        description={`Placed ${orderDate.format(order.createdAt)} by ${order.customer} · Bank link sent, not paid yet`}
        actions={
          <>
            <ConfirmDialog
              trigger={<Button>Refund</Button>}
              title={`Refund order #${order.id}?`}
              description={`${money.format(order.totalCents / 100)} goes back to ${order.customer}. This cannot be undone.`}
              confirmLabel="Refund"
              tone="danger"
              onConfirm={async () => {
                await new Promise((resolve) => setTimeout(resolve, 800));
                toast.success("Refund sent");
              }}
            />
            <Menu
              trigger={<IconButton icon={Ellipsis} label="More actions" variant="secondary" />}
              items={[
                { label: "Print invoice", icon: Printer, onSelect: () => toast("Printing") },
                { label: "Duplicate", icon: Copy, onSelect: () => toast("Duplicated") },
                { kind: "separator" },
                { label: "Delete", icon: Trash2, tone: "danger", onSelect: () => toast.error("Deleted") },
              ]}
            />
            <Button variant="primary" icon={Check} onClick={() => toast.success("Marked as paid")}>
              Mark as paid
            </Button>
          </>
        }
      />
      <PageTabs
        value={tab}
        onValueChange={setTab}
        tabs={[
          { value: "details", label: "Details" },
          { value: "payments", label: "Payments" },
          { value: "shipments", label: "Shipments" },
          { value: "activity", label: "Activity", count: 6 },
        ]}
      />
      <SplitLayout
        aside={
          <>
            <Card title="Summary">
              <DetailList
                items={[
                  { label: "Subtotal", value: money.format((order.totalCents - vat) / 100) },
                  { label: "Shipping", value: "Free" },
                  { label: "VAT 24%", value: money.format(vat / 100) },
                  { label: "Total", value: money.format(order.totalCents / 100), emphasis: true },
                  { label: "Payment", value: <Badge tone={status.tone}>{status.label}</Badge> },
                ]}
              />
            </Card>
            <Card
              title="Activity"
              action={
                <Button variant="link" onClick={() => toast("Note editor is not in the demo")}>
                  Add note
                </Button>
              }
            >
              <ActivityLog
                items={[
                  { id: "1", title: "Kaarel Õun added a note", meta: "Today, 14:20", note: "Customer asked us to ship on Monday, not before.", tone: "accent" },
                  { id: "2", title: "Payment link sent to jonas@berg.dev", meta: "Nov 27, 13:06 · automatic" },
                  { id: "3", title: "Order placed", meta: "Nov 27, 13:05 · web shop" },
                ]}
              />
            </Card>
          </>
        }
      >
        <Card title="Customer">
          <FormGrid>
            <Field label="Full name">
              <TextInput value={form.name} onChange={set("name")} />
            </Field>
            <Field label="Email" hint="Receipts and shipping updates go here.">
              <TextInput type="email" value={form.email} onChange={set("email")} />
            </Field>
            <Field label="Phone">
              <TextInput type="tel" value={form.phone} onChange={set("phone")} />
            </Field>
            <Field label="Company">
              <TextInput value={form.company} onChange={set("company")} />
            </Field>
          </FormGrid>
        </Card>
        <Card title="Shipping address">
          <FormGrid columns={3}>
            <Field label="Street" span="full" error={form.street.trim() ? undefined : "Enter a street address."}>
              <TextInput value={form.street} onChange={set("street")} />
            </Field>
            <Field label="City">
              <TextInput value={form.city} onChange={set("city")} />
            </Field>
            <Field label="Postal code">
              <TextInput inputMode="numeric" value={form.postalCode} onChange={set("postalCode")} />
            </Field>
            <Field label="Country">
              <Select
                value={form.country}
                onValueChange={(country) => setForm((current) => ({ ...current, country }))}
                options={[
                  { value: "EE", label: "Estonia" },
                  { value: "LV", label: "Latvia" },
                  { value: "FI", label: "Finland" },
                ]}
              />
            </Field>
          </FormGrid>
        </Card>
        <Card
          title="Items"
          flush
          action={
            <Button variant="link" onClick={() => toast("Item picker is not in the demo")}>
              Add item
            </Button>
          }
        >
          <OrderItems />
        </Card>
        <UnsavedChangesBar
          dirty={changed.length > 0}
          summary={`${changed.map((key) => labels[key]).join(", ")} changed`}
          saving={saving}
          onDiscard={() => setForm(saved)}
          onSave={async () => {
            setSaving(true);
            await new Promise((resolve) => setTimeout(resolve, 700));
            setSaved(form);
            setSaving(false);
            toast.success("Changes saved");
          }}
        />
      </SplitLayout>
    </Page>
  );
}
