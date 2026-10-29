import type { ResourceStatus } from "~/ui/resource-status";

// Hetzner reports more server states than the status dot shows.
export function serverDotStatus(status: string): ResourceStatus {
  switch (status) {
    case "running":
      return "running";
    case "off":
      return "off";
    case "initializing":
    case "starting":
    case "rebuilding":
    case "migrating":
      return "starting";
    case "stopping":
    case "deleting":
      return "stopping";
    default:
      return "error";
  }
}
