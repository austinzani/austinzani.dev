/**
 * Dog Log upload rules shared by the upload page (browser) and its action
 * (server). The database repeats the dog count rule as a CHECK constraint.
 */

export const HOT_DOG_BUCKET = "hot-dogs";
export const MAX_VIDEO_BYTES = 2 * 1024 * 1024 * 1024;
export const MAX_VIDEO_SECONDS = 600;
export const MIN_DOG_COUNT = 1;
export const MAX_DOG_COUNT = 10;

const UUID_PATTERN = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** `{sentence_id}/{upload_uuid}/original.{ext}`, the raw upload's storage path. */
export function buildOriginalPath(
  sentenceId: number,
  uploadId: string,
  fileName: string
): string {
  const match = /\.([a-z0-9]{1,5})$/i.exec(fileName);
  const extension = match ? match[1].toLowerCase() : "mp4";
  return `${sentenceId}/${uploadId}/original.${extension}`;
}

export function isOriginalPathForSentence(
  path: string,
  sentenceId: number
): boolean {
  return new RegExp(
    `^${sentenceId}/${UUID_PATTERN}/original\\.[a-z0-9]{1,5}$`
  ).test(path);
}

/** A whole number of hot dogs from 1 to 10, or null. */
export function parseDogCount(raw: unknown): number | null {
  if (typeof raw !== "string" || !/^\d+$/.test(raw.trim())) return null;
  const count = Number(raw.trim());
  return count >= MIN_DOG_COUNT && count <= MAX_DOG_COUNT ? count : null;
}

/** A message explaining why the file can't be a Dog Log, or null when it can. */
export function checkVideoFile(file: {
  type: string;
  size: number;
  durationSeconds: number | null;
}): string | null {
  if (!file.type.startsWith("video/")) {
    return "That isn't a video. Dog Logs are videos only.";
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return "That video is over 2GB. Trim it or record a shorter one.";
  }
  // Some browsers can't read a real video's length (HEVC on desktop, slow
  // metadata). Let it through: the bot checks the length again with ffprobe.
  if (file.durationSeconds === null || !Number.isFinite(file.durationSeconds)) {
    return null;
  }
  if (file.durationSeconds > MAX_VIDEO_SECONDS) {
    return "That video is over 10 minutes. Trim it or record a shorter one.";
  }
  return null;
}
