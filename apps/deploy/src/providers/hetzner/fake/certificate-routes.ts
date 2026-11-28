import { X509Certificate } from "node:crypto";
import type {
  Reply,
  Route,
  RouteContext,
} from "~/providers/hetzner/fake/fake-http";
import type { RawCertificate } from "~/providers/hetzner/fake/fake-state";
import { z } from "zod/v4";
import {
  fail,
  invalidInput,
  notFound,
  numericParam,
  ok,
} from "~/providers/hetzner/fake/fake-http";

// Managed certificates finish issuance when their action ends. Uploaded ones are parsed at once.
const certificateBody = z.discriminatedUnion("type", [
  z.object({
    name: z.string().min(1),
    labels: z.record(z.string(), z.string()).optional(),
    type: z.literal("managed"),
    domain_names: z.array(z.string()).min(1),
  }),
  z.object({
    name: z.string().min(1),
    labels: z.record(z.string(), z.string()).optional(),
    type: z.literal("uploaded"),
    certificate: z.string(),
    private_key: z.string(),
  }),
]);

function domainsOf(certificate: X509Certificate) {
  const names = (certificate.subjectAltName ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.startsWith("DNS:"))
    .map((entry) => entry.slice(4));
  return names.length > 0
    ? names
    : [/CN=([^\n,]+)/.exec(certificate.subject)?.[1] ?? "unknown"];
}

function createCertificate(context: RouteContext): Reply {
  const { engine } = context;
  const parsed = certificateBody.safeParse(context.body);
  if (!parsed.success) return invalidInput("body", parsed.error.message);
  const input = parsed.data;
  if (engine.state.certificates.some((entry) => entry.name === input.name)) {
    return fail(409, "uniqueness_error", "name is already used", {
      fields: [{ name: "name" }],
    });
  }
  const base = {
    id: engine.nextId(),
    name: input.name,
    labels: input.labels ?? {},
    created: engine.isoNow(),
    used_by: [],
  };
  if (input.type === "uploaded") {
    let parsedCertificate: X509Certificate;
    try {
      parsedCertificate = new X509Certificate(input.certificate);
    } catch {
      return invalidInput("certificate", "certificate is not valid PEM");
    }
    const certificate: RawCertificate = {
      ...base,
      type: "uploaded",
      certificate: input.certificate,
      not_valid_before: new Date(parsedCertificate.validFrom).toISOString(),
      not_valid_after: new Date(parsedCertificate.validTo).toISOString(),
      domain_names: domainsOf(parsedCertificate),
      fingerprint: parsedCertificate.fingerprint256,
      status: null,
    };
    engine.state.certificates.push(certificate);
    return ok({ certificate: structuredClone(certificate), action: null }, 201);
  }
  const certificate: RawCertificate = {
    ...base,
    type: "managed",
    certificate: null,
    not_valid_before: null,
    not_valid_after: null,
    domain_names: input.domain_names,
    fingerprint: null,
    status: { issuance: "pending", renewal: "unavailable", error: null },
  };
  engine.state.certificates.push(certificate);
  const action = engine.startAction(
    "create_certificate",
    [{ id: certificate.id, type: "certificate" }],
    () => {
      const now = Date.parse(engine.isoNow());
      certificate.status = {
        issuance: "completed",
        renewal: "scheduled",
        error: null,
      };
      certificate.certificate =
        "-----BEGIN CERTIFICATE-----\nfake\n-----END CERTIFICATE-----";
      certificate.not_valid_before = new Date(now).toISOString();
      certificate.not_valid_after = new Date(
        now + 90 * 86_400_000,
      ).toISOString();
      certificate.fingerprint = `fake:${certificate.id}`;
    },
  );
  return ok({ certificate: structuredClone(certificate), action }, 201);
}

export const certificateRoutes: Route[] = [
  { method: "POST", path: "/certificates", handle: createCertificate },
  {
    method: "DELETE",
    path: "/certificates/{id}",
    handle: (context) => {
      const id = numericParam(context, "id");
      const { state } = context.engine;
      const certificate = state.certificates.find((entry) => entry.id === id);
      if (!certificate) return notFound("certificate");
      if (certificate.used_by.length > 0) {
        return fail(409, "conflict", "certificate is still in use");
      }
      state.certificates = state.certificates.filter(
        (entry) => entry !== certificate,
      );
      return { status: 204 };
    },
  },
];
