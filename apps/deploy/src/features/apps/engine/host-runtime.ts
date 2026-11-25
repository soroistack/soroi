// Names, paths and pinned versions shared by the host cloud-init and the host agent.

export const DOCKER_NETWORK = "orbit";
// BuildKit builder in its own container, so the build memory and CPU limits hold.
// v2 has a low CPU priority, v3 half the memory. A new name makes servers replace the old builder once.
export const BUILDER_NAME = "orbit-builder-v3";
export const OLD_BUILDER_NAMES = ["orbit-builder", "orbit-builder-v2"];
export const DOCKER_MAJOR = "29";

export const RAILPACK_VERSION = "0.43.0";
export const RAILPACK_SHA256 =
  "248a8f60f36854aabed6124113631078a802de3461660855fc4de9c26065c1fb";
export const RAILPACK_FRONTEND = `ghcr.io/railwayapp/railpack-frontend:v${RAILPACK_VERSION}`;

export const CADDY_ADMIN_ADDRESS = "localhost:2019";

export const HOST_DATA_DIR = "/var/lib/orbit-agent";
export const HOST_STATE_PATH = `${HOST_DATA_DIR}/host-state.json`;
export const CADDY_DIR = `${HOST_DATA_DIR}/caddy`;
export const CADDY_LAST_GOOD_PATH = `${CADDY_DIR}/last-good.json`;
export const CADDY_NEXT_PATH = `${CADDY_DIR}/next.json`;
export const LOCAL_SITES_PATH = "/etc/orbit/local-sites.json";
export const BUILDS_DIR = `${HOST_DATA_DIR}/builds`;
// Env files live here for the seconds between write and container start.
export const ENV_FILES_DIR = `${HOST_DATA_DIR}/env`;

export const APP_LABEL = "orbit.app";
export const DEPLOYMENT_LABEL = "orbit.deployment";

export function imageRepository(slug: string) {
  return `orbit/${slug}`;
}

export function imageTag(slug: string, deploymentId: string) {
  return `${imageRepository(slug)}:${deploymentId}`;
}

export function containerName(slug: string, deploymentId: string) {
  return `${slug}-${deploymentId.slice(0, 8)}`;
}
