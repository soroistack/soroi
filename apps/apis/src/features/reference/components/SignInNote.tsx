import { AboutText } from "~/features/reference/components/AboutText";
import { variableName } from "~/features/reference/curl";
import { CodeBlock } from "~/ui/CodeBlock";

// The headers that go with every endpoint that needs sign-in, and where their values come from.
export function SignInNote({
  headers,
  values,
}: {
  headers: Record<string, string>;
  values: { name: string; about?: string }[];
}) {
  const lines = Object.entries(headers);
  if (lines.length === 0) return null;
  const used = values.filter((value) =>
    lines.some(([, template]) => template.includes(`{{${value.name}}}`)),
  );
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Sign-in</h2>
      <CodeBlock
        title="With every endpoint that needs it"
        value={lines
          .map(
            ([name, template]) =>
              `${name}: ${template.replaceAll(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, key: string) => `$${variableName(key)}`)}`,
          )
          .join("\n")}
      />
      {used.map((value) =>
        value.about ? (
          <p key={value.name} className="text-fg-muted text-sm">
            <code className="text-fg font-mono text-xs">
              {`$${variableName(value.name)}`}
            </code>{" "}
            <AboutText text={value.about} />
          </p>
        ) : null,
      )}
    </section>
  );
}
