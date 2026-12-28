import type { Case, Endpoint, Step } from "~/features/api-doc/api-doc";
import type { PublicEndpoint } from "~/features/publishing/public-doc";

// The same pages show an API to the team and to the public. The base says where their links go.
export type ReferenceBase =
  | { kind: "team"; projectId: string }
  | { kind: "public"; slug: string };

// The team's endpoint has a source and cases. The public one never has them.
export type EndpointView = Pick<
  PublicEndpoint,
  "method" | "path" | "name" | "about" | "auth"
> &
  Pick<Partial<PublicEndpoint>, "params" | "responses"> & {
    body?: Partial<NonNullable<Endpoint["body"]>>;
    source?: string;
    cases?: Case[];
  };

export interface FlowView {
  name: string;
  about?: string;
  steps?: (Partial<Step> & Pick<Step, "call">)[];
}
