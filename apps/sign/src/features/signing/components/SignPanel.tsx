import type { SigningView } from "~/features/documents/format";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { EmailCodeForm } from "~/features/signing/components/EmailCodeForm";
import { SmartIdForm } from "~/features/signing/components/SmartIdForm";

export function SignPanel({
  token,
  view,
  onSigned,
}: {
  token: string;
  view: SigningView;
  onSigned: () => Promise<void>;
}) {
  const [method, setMethod] = useState<"smart-id" | "email">(
    view.smartId ? "smart-id" : "email",
  );
  const tab = (active: boolean) =>
    cn(
      "rounded-chip flex-1 cursor-pointer px-3 py-1.5 text-sm font-medium transition-colors",
      active ? "bg-surface text-fg" : "text-fg-muted hover:text-fg",
    );
  return (
    <section className="bg-raised/60 rounded-panel flex flex-col gap-4 p-4">
      <h2 className="font-medium">Sign this document</h2>
      {view.smartId ? (
        <div className="bg-raised rounded-control flex gap-1 p-1">
          <button
            type="button"
            className={tab(method === "smart-id")}
            onClick={() => setMethod("smart-id")}
          >
            Smart-ID
          </button>
          <button
            type="button"
            className={tab(method === "email")}
            onClick={() => setMethod("email")}
          >
            E-mail code
          </button>
        </div>
      ) : null}
      {method === "smart-id" && view.smartId ? (
        <SmartIdForm
          token={token}
          demo={view.smartId.demo}
          onSigned={onSigned}
        />
      ) : (
        <EmailCodeForm
          token={token}
          email={view.me.email}
          defaultName={view.me.name.includes("@") ? "" : view.me.name}
          onSigned={onSigned}
        />
      )}
    </section>
  );
}
