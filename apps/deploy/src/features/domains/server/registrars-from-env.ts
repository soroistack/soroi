import type { Registrars } from "~/features/domains/server/domain-deps";
import type { FakeRegistrar } from "~/providers/registrar/fake-registrar";
import { env } from "~/platform/env";
import { createInwxClient } from "~/providers/inwx/client";
import { createInwxRegistrar } from "~/providers/inwx/registrar";
import { createPorkbunClient } from "~/providers/porkbun/client";
import { createPorkbunRegistrar } from "~/providers/porkbun/registrar";
import {
  createFakeInwx,
  createFakePorkbun,
} from "~/providers/registrar/fake-registrar";

const store = globalThis as {
  dokkrDevRegistrars?: { porkbun: FakeRegistrar; inwx: FakeRegistrar };
};
let cached: Registrars | null = null;

// Real clients for configured registrars. In development, a registrar without keys is an
// in-memory fake so the UI works. In production it is missing, and buying refuses.
export function registrarsFromEnv(): Registrars {
  if (cached) return cached;
  const dev = env.APP_ENV === "development";
  if (dev) {
    store.dokkrDevRegistrars ??= {
      porkbun: createFakePorkbun(),
      inwx: createFakeInwx(),
    };
  }
  const porkbun =
    env.PORKBUN_API_KEY && env.PORKBUN_SECRET_KEY
      ? createPorkbunRegistrar(
          createPorkbunClient({
            apiKey: env.PORKBUN_API_KEY,
            secretKey: env.PORKBUN_SECRET_KEY,
            baseUrl: env.PORKBUN_BASE_URL,
          }),
        )
      : (store.dokkrDevRegistrars?.porkbun.registrar ?? null);
  const inwx =
    env.INWX_USERNAME && env.INWX_PASSWORD
      ? createInwxRegistrar(
          createInwxClient({
            username: env.INWX_USERNAME,
            password: env.INWX_PASSWORD,
            ote: env.INWX_OTE,
          }),
        )
      : (store.dokkrDevRegistrars?.inwx.registrar ?? null);
  cached = { porkbun, inwx };
  return cached;
}
