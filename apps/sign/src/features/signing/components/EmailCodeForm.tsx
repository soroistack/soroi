import { useState } from "react";
import { Button, inputClasses } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { useTRPC } from "~/platform/trpc-client";

export function EmailCodeForm({
  token,
  email,
  defaultName,
  onSigned,
}: {
  token: string;
  email: string;
  defaultName: string;
  onSigned: () => Promise<void>;
}) {
  const trpc = useTRPC();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState(defaultName);
  const [agreed, setAgreed] = useState(false);
  const send = useMutation(
    trpc.signing.sendEmailCode.mutationOptions({
      onSuccess: (result) => setSentTo(result.email),
    }),
  );
  const sign = useMutation(
    trpc.signing.signWithEmail.mutationOptions({ onSuccess: onSigned }),
  );

  if (!sentTo)
    return (
      <div className="flex flex-col gap-3">
        <p className="text-fg-muted text-sm">
          No Smart-ID? We send a code to {email}. You type it with your name.
        </p>
        {send.error ? (
          <p className="text-danger text-sm">{send.error.message}</p>
        ) : null}
        <Button loading={send.isPending} onClick={() => send.mutate({ token })}>
          <Mail />
          Send me a code
        </Button>
        <p className="text-fg-subtle text-caption">
          A simple electronic signature: valid for most agreements, but not
          where the law asks for a qualified one.
        </p>
      </div>
    );
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        sign.mutate({ token, code, name });
      }}
    >
      <p className="text-fg-muted text-sm">
        We sent a 6-digit code to {sentTo}.
      </p>
      <input
        className={`${inputClasses} h-10 font-mono tracking-widest`}
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        placeholder="Code"
        value={code}
        onChange={(event) => setCode(event.target.value)}
      />
      <input
        className={`${inputClasses} h-10`}
        autoComplete="name"
        required
        placeholder="Your full name"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="accent-accent mt-1"
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
        />
        I have read the document and I sign it.
      </label>
      {sign.error ? (
        <p className="text-danger text-sm">{sign.error.message}</p>
      ) : null}
      <div className="flex gap-2">
        <Button
          type="submit"
          variant="primary"
          disabled={!agreed}
          loading={sign.isPending}
        >
          Sign
        </Button>
        <Button
          variant="ghost"
          loading={send.isPending}
          onClick={() => send.mutate({ token })}
        >
          Send a new code
        </Button>
      </div>
      {send.error ? (
        <p className="text-danger text-sm">{send.error.message}</p>
      ) : null}
    </form>
  );
}
