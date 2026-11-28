import { Field } from "~/ui/Field";
import { TextInput } from "~/ui/TextInput";

export function SiteFields({
  defaults,
}: {
  defaults?: { name: string; domain: string; tag: string };
}) {
  return (
    <>
      <Field label="Name">
        <TextInput
          name="name"
          defaultValue={defaults?.name}
          placeholder="Shop"
          autoComplete="off"
          required
        />
      </Field>
      <Field
        label="Domain"
        hint="Subdomains count too: app.shop.ee belongs to shop.ee"
      >
        <TextInput
          name="domain"
          defaultValue={defaults?.domain}
          placeholder="shop.ee"
          autoComplete="off"
          spellCheck={false}
          className="font-mono"
          required
        />
      </Field>
      <Field
        label="Tag"
        hint="Groups apps on the overview, like a client or “side projects”"
      >
        <TextInput
          name="tag"
          defaultValue={defaults?.tag}
          placeholder="Optional"
          autoComplete="off"
        />
      </Field>
    </>
  );
}
