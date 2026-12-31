import { useSyncExternalStore } from "react";

const never = () => () => {};

export const useMac = () =>
  useSyncExternalStore(
    never,
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  );
