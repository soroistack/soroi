export type RotationRow = {
  accessId: string;
  userId: string;
  userName: string | null;
  userEmail: string | null;
  revokedAt: Date;
  projectId: string;
  projectName: string;
  // Item names are encrypted, so the browser looks them up by id.
  itemId: string;
  valueChangedAt: Date;
  opened: number;
  lastOpenedAt: Date | null;
};
