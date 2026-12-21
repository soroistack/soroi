// Names, paths and pinned versions shared by the host cloud-init and the host agent.

export const DOCKER_NETWORK = "dokkr";
// BuildKit builder in its own container, so the build memory and CPU limits hold.
export const BUILDER_NAME = "dokkr-builder";
export const DOCKER_MAJOR = "29";
// The live image and one earlier version per app, for a rollback.
export const KEEP_IMAGES_PER_APP = 2;

export const RAILPACK_VERSION = "0.43.0";
export const RAILPACK_SHA256 =
  "248a8f60f36854aabed6124113631078a802de3461660855fc4de9c26065c1fb";
// Pinned by digest: the frontend runs in the privileged builder and sees every build secret.
export const RAILPACK_FRONTEND = `ghcr.io/railwayapp/railpack-frontend:v${RAILPACK_VERSION}@sha256:355ef61fae6f2551103cd8b10c710cb07167dd353d561f15c69b8d7ac1c676cc`;

export const CADDY_ADMIN_ADDRESS = "localhost:2019";

export const HOST_DATA_DIR = "/var/lib/dokkr-agent";
export const HOST_STATE_PATH = `${HOST_DATA_DIR}/host-state.json`;
export const CADDY_DIR = `${HOST_DATA_DIR}/caddy`;
export const CADDY_LAST_GOOD_PATH = `${CADDY_DIR}/last-good.json`;
export const CADDY_NEXT_PATH = `${CADDY_DIR}/next.json`;
export const LOCAL_SITES_PATH = "/etc/dokkr/local-sites.json";
export const BUILDS_DIR = `${HOST_DATA_DIR}/builds`;
// Env files live here for the seconds between write and container start.
export const ENV_FILES_DIR = `${HOST_DATA_DIR}/env`;

export const APP_LABEL = "dokkr.app";
export const DEPLOYMENT_LABEL = "dokkr.deployment";

export function imageRepository(slug: string) {
  return `dokkr/${slug}`;
}

export function imageTag(slug: string, deploymentId: string) {
  return `${imageRepository(slug)}:${deploymentId}`;
}

export function containerName(slug: string, deploymentId: string) {
  return `${slug}-${deploymentId.slice(0, 8)}`;
}
