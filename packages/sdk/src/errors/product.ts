import type { Options } from "./core.js";
import type { Product } from "../shared.js";
import {
  addBreadcrumb,
  captureException,
  captureMessage,
  captureRequestError,
  expressErrorHandler,
  flush,
  isEnabled,
  lastEventId,
  sendReport,
  setTag,
  setUser,
  wrapHandler,
} from "./core.js";
import { appUrl } from "../shared.js";

export const errorsApi = {
  addBreadcrumb,
  captureException,
  captureMessage,
  captureRequestError,
  expressErrorHandler,
  flush,
  isEnabled,
  lastEventId,
  sendReport,
  setTag,
  setUser,
  wrapHandler,
};

export type ErrorsApi = typeof errorsApi;

export type ErrorsOptions = Omit<Options, "dsn" | "key" | "url"> & {
  // A Monitor project id of the key's workspace. Without it, events go to the key's own project.
  project?: string;
  url?: string;
};

export function errorsProduct(init: (options: Options) => void) {
  return (options: ErrorsOptions = {}): Product<"errors", ErrorsApi, "anywhere"> => ({
    name: "errors",
    runs: "anywhere",
    setup: (setup) => {
      init({
        environment: setup.environment,
        release: setup.release,
        ...options,
        key: setup.key,
        url: options.url ?? appUrl("monitor", setup.domain),
      });
      return errorsApi;
    },
  });
}
