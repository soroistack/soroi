import type { SecretKind } from "~/features/secrets/secret-kinds";

export type RotationRow = {
  accessId: string;
  userId: string;
  userName: string | null;
  userEmail: string | null;
  revokedAt: Date;
  projectId: string;
  projectName: string;
  secretId: string;
  // Null for end-to-end items: the server cannot read their names.
  secretName: string | null;
  kind: SecretKind | null;
  encrypted: boolean;
  valueChangedAt: Date;
  opened: number;
  lastOpenedAt: Date | null;
};
