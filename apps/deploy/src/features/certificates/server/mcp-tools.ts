import { z } from "zod/v4";
import { listCertificates } from "~/features/certificates/server/service";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";

export const listCertificatesTool = defineMcpTool({
  name: "list_certificates",
  title: "List certificates",
  description:
    "Lists the TLS certificates of the workspace: name, managed (Let's Encrypt) or uploaded, domains, status (issuing, ready, failed, expired), expiry and the load balancers that use them. Private keys are never shown.",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const certificates = await listCertificates(db, workspace.id);
    return { text: `${certificates.length} certificates.`, data: certificates };
  },
});

export const certificateTools = [listCertificatesTool];
