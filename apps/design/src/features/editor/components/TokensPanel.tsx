import type { TextToken, Token } from "~/features/design/design";
import { Plus, X } from "lucide-react";
import { InspectorSection } from "~/features/editor/components/InspectorSection";
import { inspectorInput } from "~/features/editor/inspector-classes";
import { useEditorStore } from "~/features/editor/use-editor";
import { cn } from "~/ui/class-names";

function nextName(tokens: Token[], kind: Token["kind"], base: string) {
  let name = base;
  for (
    let index = 2;
    tokens.some((token) => token.kind === kind && token.name === name);
    index++
  )
    name = `${base}-${index}`;
  return name;
}

// The project's tokens, shown when nothing is selected. Layers use colors as $name.
export function TokensPanel({ tokens }: { tokens: Token[] }) {
  const store = useEditorStore();
  const colors = tokens.filter((token) => token.kind === "color");
  const texts = tokens.filter(
    (token): token is TextToken => token.kind === "text",
  );

  return (
    <>
      <InspectorSection
        title="Color tokens"
        action={
          <button
            type="button"
            aria-label="Add color token"
            className="text-fg-muted hover:bg-raised hover:text-fg rounded-chip grid size-6 cursor-pointer place-items-center"
            onClick={() =>
              store.apply([
                {
                  op: "setToken",
                  token: {
                    kind: "color",
                    name: nextName(tokens, "color", "color"),
                    value: "#c2410c",
                  },
                },
              ])
            }
          >
            <Plus className="size-3.5" />
          </button>
        }
      >
        {colors.length === 0 ? (
          <p className="text-fg-subtle text-xs">No color tokens yet.</p>
        ) : null}
        {colors.map((token) => (
          <div key={token.name} className="group flex items-center gap-1.5">
            <label
              className="border-line-strong rounded-chip relative size-6 shrink-0 cursor-pointer overflow-hidden border"
              style={{ background: token.value as string }}
            >
              <input
                type="color"
                aria-label={`${token.name} color`}
                className="absolute inset-0 cursor-pointer opacity-0"
                value={(token.value as string).slice(0, 7)}
                onChange={(event) =>
                  store.apply([
                    {
                      op: "setToken",
                      token: {
                        kind: "color",
                        name: token.name,
                        value: event.currentTarget.value,
                      },
                    },
                  ])
                }
              />
            </label>
            <span className="text-fg min-w-0 flex-1 truncate font-mono text-xs">
              ${token.name}
            </span>
            <span className="text-fg-subtle text-2xs font-mono">
              {token.value as string}
            </span>
            <button
              type="button"
              aria-label={`Delete ${token.name}`}
              className="text-fg-subtle hover:text-danger invisible grid size-5 cursor-pointer place-items-center group-hover:visible"
              onClick={() =>
                store.apply([
                  { op: "deleteToken", kind: "color", name: token.name },
                ])
              }
            >
              <X className="size-3" />
            </button>
          </div>
        ))}
      </InspectorSection>
      <InspectorSection
        title="Text styles"
        action={
          <button
            type="button"
            aria-label="Add text style"
            className="text-fg-muted hover:bg-raised hover:text-fg rounded-chip grid size-6 cursor-pointer place-items-center"
            onClick={() =>
              store.apply([
                {
                  op: "setToken",
                  token: {
                    kind: "text",
                    name: nextName(tokens, "text", "body"),
                    value: {
                      fontFamily: "IBM Plex Sans",
                      fontSize: 16,
                      fontWeight: 400,
                      lineHeight: 1.5,
                      letterSpacing: 0,
                    },
                  },
                },
              ])
            }
          >
            <Plus className="size-3.5" />
          </button>
        }
      >
        {texts.length === 0 ? (
          <p className="text-fg-subtle text-xs">No text styles yet.</p>
        ) : null}
        {texts.map((token) => (
          <div key={token.name} className="group flex flex-col gap-1">
            <div className="flex items-center gap-1.5">
              <span className="text-fg min-w-0 flex-1 truncate text-xs font-medium">
                {token.name}
              </span>
              <button
                type="button"
                aria-label={`Delete ${token.name}`}
                className="text-fg-subtle hover:text-danger invisible grid size-5 cursor-pointer place-items-center group-hover:visible"
                onClick={() =>
                  store.apply([
                    { op: "deleteToken", kind: "text", name: token.name },
                  ])
                }
              >
                <X className="size-3" />
              </button>
            </div>
            <input
              key={`${token.value.fontFamily}-${token.value.fontSize}-${token.value.fontWeight}-${token.value.lineHeight}`}
              aria-label={`${token.name} value`}
              className={cn(inspectorInput, "font-mono")}
              defaultValue={`${token.value.fontFamily} ${token.value.fontSize}/${token.value.lineHeight} ${token.value.fontWeight}`}
              title="Family size/line-height weight, e.g. Fraunces 32/1.2 600"
              onBlur={(event) => {
                const match =
                  /^(.+?)\s+(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\s+(\d{3})$/.exec(
                    event.currentTarget.value.trim(),
                  );
                if (!match) return;
                store.apply([
                  {
                    op: "setToken",
                    token: {
                      kind: "text",
                      name: token.name,
                      value: {
                        ...token.value,
                        fontFamily: match[1]!,
                        fontSize: Number(match[2]),
                        lineHeight: Number(match[3]),
                        fontWeight: Number(match[4]),
                      },
                    },
                  },
                ]);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          </div>
        ))}
      </InspectorSection>
    </>
  );
}
