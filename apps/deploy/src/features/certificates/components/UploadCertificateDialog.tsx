import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { uploadCertificateRequest } from "~/features/certificates/certificates";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Textarea } from "~/ui/Textarea";

// The upload is free and runs at once. The private key goes to the cloud and Orbit forgets it.
export function UploadCertificateDialog() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [certificate, setCertificate] = useState("");
  const [privateKey, setPrivateKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const upload = useMutation(
    trpc.certificates.upload.mutationOptions({
      onSuccess: async () => {
        toast.success(`Certificate "${name.trim()}" uploaded.`);
        await queryClient.invalidateQueries({
          queryKey: trpc.certificates.list.queryKey(),
        });
        setOpen(false);
      },
      onError: (failure) => setError(failure.message),
    }),
  );

  function submit() {
    const parsed = uploadCertificateRequest.safeParse({
      name,
      certificate,
      privateKey,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the certificate.");
      return;
    }
    setError(null);
    upload.mutate(parsed.data);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setName("");
          setCertificate("");
          setPrivateKey("");
          setError(null);
        }
      }}
      trigger={
        <Button variant="secondary">
          <Upload />
          Upload certificate
        </Button>
      }
      title="Upload a certificate"
      description="Paste the PEM certificate with its chain, and its private key. Orbit sends the key to the cloud and never stores it. Free."
      size="lg"
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Field label="Name">
          <Input
            autoComplete="off"
            placeholder="shop"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Certificate">
          <Textarea
            mono
            spellCheck={false}
            rows={6}
            placeholder="-----BEGIN CERTIFICATE-----"
            value={certificate}
            onChange={(event) => setCertificate(event.target.value)}
          />
        </Field>
        <Field
          label="Private key"
          hint="Unencrypted PEM. It is not shown again."
        >
          <Textarea
            mono
            spellCheck={false}
            autoComplete="off"
            rows={5}
            placeholder="-----BEGIN PRIVATE KEY-----"
            value={privateKey}
            onChange={(event) => setPrivateKey(event.target.value)}
          />
        </Field>
        {error ? (
          <p className="text-danger text-sm" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={upload.isPending}>
            Upload certificate
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
