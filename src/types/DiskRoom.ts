export interface DiskRoom {
  ok: boolean;
  freeBytes: number | null;
  neededBytes: number;
  // What has to be free for the check to pass: the files plus the margin left
  // for the system. Shown to the player instead of neededBytes, which read
  // «needs 0 B, 218 MB free» when only the margin was missing (GRB-Y515-BEV6).
  requiredBytes?: number;
  drive: string;
}
