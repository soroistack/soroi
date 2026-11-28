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
  secretName: string;
  kind: SecretKind;
  valueChangedAt: Date;
  opened: number;
  lastOpenedAt: Date | null;
};
