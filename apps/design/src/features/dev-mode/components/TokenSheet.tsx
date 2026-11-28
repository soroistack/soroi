import type { TextToken, Token } from "~/features/design/design";
import { fontStack } from "~/features/design/design";
import { CopyValue } from "~/features/dev-mode/components/CopyValue";
import { SpecSection } from "~/features/dev-mode/components/SpecSection";

// The project's tokens as a dev cheat sheet: every color and text style with its class.
export function TokenSheet({ tokens }: { tokens: Token[] }) {
  const colors = tokens.filter((token) => token.kind === "color");
  const texts = tokens.filter(
    (token): token is TextToken => token.kind === "text",
  );
  return (
    <>
      <SpecSection title="Color tokens">
        {colors.length === 0 ? (
          <p className="text-fg-subtle px-2 text-xs">No color tokens yet.</p>
        ) : null}
        {colors.map((token) => (
          <CopyValue
            key={token.name}
            label={
              <span className="flex items-center gap-2">
                <span
                  className="border-line-strong size-4 shrink-0 rounded-sm border"
                  style={{ background: token.value as string }}
                />
                <span className="text-fg truncate font-mono">{token.name}</span>
              </span>
            }
            value={token.value as string}
            display={
              <span className="text-fg-muted">{token.value as string}</span>
            }
            className="[&>span:first-child]:w-28"
          />
        ))}
      </SpecSection>
      <SpecSection title="Text styles">
        {texts.length === 0 ? (
          <p className="text-fg-subtle px-2 text-xs">No text styles yet.</p>
        ) : null}
        {texts.map((token) => (
          <div key={token.name} className="flex flex-col">
            <span
              className="text-fg truncate px-2 pt-1"
              style={{
                fontFamily: fontStack(token.value.fontFamily),
                fontSize: Math.min(token.value.fontSize, 26),
                fontWeight: token.value.fontWeight,
                lineHeight: 1.25,
              }}
            >
              {token.name}
            </span>
            <CopyValue label="Class" value={`text-${token.name}`} />
            <CopyValue
              label="Values"
              value={`${token.value.fontFamily} ${token.value.fontSize}/${token.value.lineHeight} ${token.value.fontWeight}`}
            />
          </div>
        ))}
      </SpecSection>
    </>
  );
}
