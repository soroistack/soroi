import type { RelationOption } from "@kaarel/admin-ui";
import { useState } from "react";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  DateInput,
  EmptyState,
  ErrorState,
  Field,
  FileUpload,
  FormGrid,
  Kbd,
  Modal,
  MoneyInput,
  Page,
  PageHeader,
  RelationPicker,
  Select,
  Skeleton,
  SlideOver,
  TagsInput,
  Textarea,
  TextInput,
  Toggle,
  toast,
} from "@kaarel/admin-ui";
import { Mail } from "lucide-react";
import { orders } from "./orders-data";

const customers: RelationOption[] = orders.slice(0, 12).map((order) => ({
  id: order.id,
  label: order.customer,
  detail: order.email,
}));

export function ComponentsPage() {
  const [price, setPrice] = useState<number | null>(4990);
  const [tags, setTags] = useState(["wholesale", "eu"]);
  const [customer, setCustomer] = useState<RelationOption | null>(null);
  const [files, setFiles] = useState<{ name: string; size: number }[]>([]);
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <Page>
      <PageHeader
        breadcrumbs={[{ label: "System" }, { label: "Components" }]}
        title="Components"
        description="Every field, overlay and state in the package, for a quick check."
      />

      <Card title="Fields">
        <FormGrid>
          <Field label="Text" hint="A hint under the input.">
            <TextInput placeholder="Linen tote bag" />
          </Field>
          <Field label="With prefix" required>
            <TextInput type="email" prefix={<Mail />} placeholder="name@example.ee" />
          </Field>
          <Field label="Number">
            <TextInput type="number" defaultValue={3} suffix="pcs" />
          </Field>
          <Field label="Money" hint={`Stored as ${price ?? "null"} cents.`}>
            <MoneyInput value={price} onValueChange={setPrice} />
          </Field>
          <Field label="Date">
            <DateInput defaultValue="2026-11-28" />
          </Field>
          <Field label="Date and time">
            <DateInput withTime defaultValue="2026-11-28T14:30" />
          </Field>
          <Field label="Select">
            <Select
              defaultValue="paid"
              options={[
                { value: "paid", label: "Paid" },
                { value: "pending", label: "Pending" },
                { value: "refunded", label: "Refunded" },
              ]}
            />
          </Field>
          <Field label="Relation picker" hint="Type to filter customers.">
            <RelationPicker options={customers} value={customer} onValueChange={setCustomer} />
          </Field>
          <Field label="Tags" hint="Enter or comma adds a tag.">
            <TagsInput value={tags} onValueChange={setTags} />
          </Field>
          <Field label="With error" error="Enter a valid VAT number, e.g. EE101234567.">
            <TextInput defaultValue="EE12" />
          </Field>
          <Field label="Notes" span="full">
            <Textarea placeholder="Visible to the team only" />
          </Field>
          <Field label="Attachments" span="full">
            <FileUpload
              multiple
              hint="PDF or image, up to 10 MB"
              files={files}
              onFiles={(picked) =>
                setFiles((current) => [...current, ...picked.map(({ name, size }) => ({ name, size }))])
              }
              onRemove={(name) => setFiles((current) => current.filter((file) => file.name !== name))}
            />
          </Field>
          <div className="flex flex-col gap-4">
            <Toggle defaultChecked label="Send reminders" description="E-mail the customer a day before." />
            <Checkbox defaultChecked label="Customer is a company" />
          </div>
        </FormGrid>
      </Card>

      <Card title="Overlays and toasts">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setModalOpen(true)}>Modal</Button>
          <SlideOver
            trigger={<Button>Slide-over</Button>}
            title="Filter orders"
            description="Narrow the list down."
            footer={<Button variant="primary">Apply</Button>}
          >
            <FormGrid columns={1}>
              <Field label="Customer">
                <RelationPicker options={customers} value={customer} onValueChange={setCustomer} />
              </Field>
              <Field label="Created after">
                <DateInput />
              </Field>
            </FormGrid>
          </SlideOver>
          <ConfirmDialog
            trigger={<Button variant="danger">Confirm dialog</Button>}
            title="Delete 3 orders?"
            description="They move to the bin for 30 days."
            confirmLabel="Delete"
            tone="danger"
            onConfirm={() => {
              toast.error("3 orders deleted");
            }}
          />
          <Button onClick={() => toast.success("Saved", { description: "All changes are stored." })}>
            Success toast
          </Button>
          <Button onClick={() => toast.error("Could not save", { description: "The server did not answer." })}>
            Error toast
          </Button>
          <span className="text-fg-muted flex items-center gap-1.5 text-sm">
            Search: <Kbd>⌘</Kbd>
            <Kbd>K</Kbd>
          </span>
        </div>
        <Modal
          open={modalOpen}
          onOpenChange={setModalOpen}
          title="Add note"
          description="Notes are visible to your team only."
          footer={
            <>
              <Button onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button
                variant="primary"
                onClick={() => {
                  setModalOpen(false);
                  toast.success("Note added");
                }}
              >
                Add note
              </Button>
            </>
          }
        >
          <Field label="Note">
            <Textarea placeholder="Customer asked us to ship on Monday" />
          </Field>
        </Modal>
      </Card>

      <Card title="Badges">
        <div className="flex flex-wrap gap-2">
          <Badge tone="neutral">Draft</Badge>
          <Badge tone="accent">Next</Badge>
          <Badge tone="success">Paid</Badge>
          <Badge tone="warning">Pending</Badge>
          <Badge tone="danger">Refunded</Badge>
          <Badge tone="info">Shipped</Badge>
          <Badge tone="info" dot={false}>
            No dot
          </Badge>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Empty state" flush>
          <EmptyState
            title="No invoices yet"
            description="Invoices appear here after the first paid order."
            action={<Button variant="primary">New invoice</Button>}
          />
        </Card>
        <Card title="Error state" flush>
          <ErrorState onRetry={() => toast("Retrying")} />
        </Card>
        <Card title="Loading skeleton">
          <div className="flex flex-col gap-3">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-24 w-full" />
          </div>
        </Card>
      </div>
    </Page>
  );
}
