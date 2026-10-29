import type { ProjectProviderFactory } from "~/features/cloud-resources/server/project-providers";
import type { FakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import {
  createHetznerProvider,
  createHetznerStorageBoxProvider,
} from "~/providers/hetzner/capabilities";
import {
  createHetznerClient,
  createStorageBoxClient,
} from "~/providers/hetzner/client";

// For tests: each project ID maps to its own in-memory Hetzner. Unknown projects fail like an unreachable API.
export function fakeProjectProviders(
  fakes: ReadonlyMap<string, FakeHetzner>,
): ProjectProviderFactory {
  return (_db, projectId, priority) => {
    const fake = fakes.get(projectId);
    if (!fake) return Promise.reject(new Error(`No fake for ${projectId}`));
    const options = {
      token: "test-token",
      baseUrl: "http://hetzner.test/v1",
      fetch: fake.fetch,
      priority,
    };
    return Promise.resolve({
      cloud: createHetznerProvider(createHetznerClient(options)),
      storageBox: createHetznerStorageBoxProvider(
        createStorageBoxClient(options),
      ),
    });
  };
}
