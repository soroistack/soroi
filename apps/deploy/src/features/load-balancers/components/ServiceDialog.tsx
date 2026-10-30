import type { ReactElement } from "react";
import type { z } from "zod/v4";
import type {
  LoadBalancerDetailData,
  LoadBalancerService,
} from "~/features/load-balancers/load-balancer-types";
import type { Protocol } from "~/features/load-balancers/load-balancers";
import { useState } from "react";
import {
  PROTOCOLS,
  serviceSchema,
} from "~/features/load-balancers/load-balancers";
import { Button } from "~/ui/Button";
import { Checkbox } from "~/ui/Checkbox";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";
import { Switch } from "~/ui/Switch";

export type ServiceRequest = z.input<typeof serviceSchema>;

interface ServiceDialogProps {
  trigger: ReactElement;
  // Set to edit a service. Its listen port stays.
  service?: LoadBalancerService;
  certificates: LoadBalancerDetailData["certificateOptions"];
  onSave: (service: ServiceRequest) => Promise<boolean>;
}

const DEFAULT_PORTS: Record<Protocol, { listen: string; destination: string }> =
  {
    http: { listen: "80", destination: "80" },
    https: { listen: "443", destination: "80" },
    tcp: { listen: "5432", destination: "5432" },
  };

export function ServiceDialog({
  trigger,
  service,
  certificates,
  onSave,
}: ServiceDialogProps) {
  const [open, setOpen] = useState(false);
  const [protocol, setProtocol] = useState<Protocol>("http");
  const [listenPort, setListenPort] = useState("80");
  const [destinationPort, setDestinationPort] = useState("80");
  const [checkProtocol, setCheckProtocol] = useState<"tcp" | "http">("http");
  const [checkPath, setCheckPath] = useState("/");
  const [sticky, setSticky] = useState(false);
  const [proxyprotocol, setProxyprotocol] = useState(false);
  const [redirectHttp, setRedirectHttp] = useState(false);
  const [certificateIds, setCertificateIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function load() {
    setError(null);
    if (!service) {
      setProtocol("http");
      setListenPort("80");
      setDestinationPort("80");
      setCheckProtocol("http");
      setCheckPath("/");
      setSticky(false);
      setProxyprotocol(false);
      setRedirectHttp(false);
      setCertificateIds([]);
      return;
    }
    setProtocol(service.protocol);
    setListenPort(String(service.listenPort));
    setDestinationPort(String(service.destinationPort));
    setCheckProtocol(service.healthCheck.protocol);
    setCheckPath(service.healthCheck.http?.path ?? "/");
    setSticky(service.stickySessions);
    setProxyprotocol(service.proxyprotocol);
    setRedirectHttp(service.redirectHttp);
    setCertificateIds(
      service.certificates.flatMap((entry) => (entry.id ? [entry.id] : [])),
    );
  }

  async function submit() {
    const destination = Number(destinationPort);
    const parsed = serviceSchema.safeParse({
      protocol,
      listenPort: Number(listenPort),
      destinationPort: destination,
      proxyprotocol,
      healthCheck: {
        protocol: checkProtocol,
        port: destination,
        http: checkProtocol === "http" ? { path: checkPath } : null,
      },
      stickySessions: protocol !== "tcp" && sticky,
      certificateIds: protocol === "https" ? certificateIds : [],
      redirectHttp: protocol === "https" && redirectHttp,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the service.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      if (await onSave(parsed.data)) setOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) load();
      }}
      trigger={trigger}
      title={service ? `Edit port ${service.listenPort}` : "Add service"}
      description="A service listens on one port and forwards to the same port or another port on every target."
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Protocol">
            <Select
              items={PROTOCOLS.map((entry) => ({
                value: entry,
                label: entry.toUpperCase(),
              }))}
              value={protocol}
              disabled={service !== undefined}
              onValueChange={(next) => {
                setProtocol(next);
                setListenPort(DEFAULT_PORTS[next].listen);
                setDestinationPort(DEFAULT_PORTS[next].destination);
                if (next === "tcp") setCheckProtocol("tcp");
              }}
            />
          </Field>
          <Field label="Listen port">
            <Input
              mono
              inputMode="numeric"
              disabled={service !== undefined}
              value={listenPort}
              onChange={(event) => setListenPort(event.target.value)}
            />
          </Field>
          <Field label="Target port">
            <Input
              mono
              inputMode="numeric"
              value={destinationPort}
              onChange={(event) => setDestinationPort(event.target.value)}
            />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
          <Field label="Health check">
            <Select
              items={[
                { value: "http", label: "HTTP" },
                { value: "tcp", label: "TCP" },
              ]}
              value={checkProtocol}
              onValueChange={(next) =>
                setCheckProtocol(next === "http" ? "http" : "tcp")
              }
            />
          </Field>
          {checkProtocol === "http" ? (
            <Field
              label="Health check path"
              hint="2xx and 3xx answers count as healthy."
            >
              <Input
                mono
                autoComplete="off"
                value={checkPath}
                onChange={(event) => setCheckPath(event.target.value)}
              />
            </Field>
          ) : null}
        </div>
        {protocol === "https" ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="text-fg mb-1 text-sm font-medium">
              Certificates
            </legend>
            {certificates.length === 0 ? (
              <p className="text-fg-muted text-sm">
                No certificates yet. Request or upload one on the Certificates
                page.
              </p>
            ) : (
              certificates.map((certificate) => (
                <Checkbox
                  key={certificate.id}
                  label={`${certificate.name} (${certificate.domainNames.join(", ")})`}
                  checked={certificateIds.includes(certificate.id)}
                  onCheckedChange={(checked) =>
                    setCertificateIds(
                      checked
                        ? [...certificateIds, certificate.id]
                        : certificateIds.filter((id) => id !== certificate.id),
                    )
                  }
                />
              ))
            )}
            <Switch
              label="Redirect HTTP to HTTPS"
              checked={redirectHttp}
              onCheckedChange={setRedirectHttp}
            />
          </fieldset>
        ) : null}
        {protocol !== "tcp" ? (
          <Switch
            label="Sticky sessions"
            checked={sticky}
            onCheckedChange={setSticky}
          />
        ) : null}
        <Switch
          label="PROXY protocol"
          checked={proxyprotocol}
          onCheckedChange={setProxyprotocol}
        />
        {error ? (
          <p className="text-danger text-sm" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {service ? "Save service" : "Add service"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
