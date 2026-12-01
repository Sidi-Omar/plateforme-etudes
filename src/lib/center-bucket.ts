import { LOGO_MAX_BYTES } from "./logo";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const CENTER_LOGO_MIME_TYPES = ["image/png", "image/jpeg", "image/svg+xml", "image/webp"] as const;

export type CenterBucketOptions = {
  public: false;
  fileSizeLimit: number;
  allowedMimeTypes: string[];
};

export type BucketError = {
  message?: string;
  status?: number;
  statusCode?: string | number;
} | null;

export type CenterBucketApi = {
  createBucket: (id: string, options: CenterBucketOptions) => Promise<{ error: BucketError }>;
  updateBucket: (id: string, options: CenterBucketOptions) => Promise<{ error: BucketError }>;
};

/** Private bucket, 1 Mo, and the image types the logo form accepts. */
export function centerBucketOptions(): CenterBucketOptions {
  return {
    public: false,
    fileSizeLimit: LOGO_MAX_BYTES,
    allowedMimeTypes: [...CENTER_LOGO_MIME_TYPES],
  };
}

export function bucketAlreadyExists(error: BucketError): boolean {
  if (!error) return false;
  if (error.status === 409 || String(error.statusCode ?? "") === "409") return true;
  return /already exists|duplicate/i.test(error.message ?? "");
}

/**
 * Create the center bucket or, when it already exists, set the same limits.
 * Safe to call again. The id is the establishment uuid.
 */
export async function ensureCenterBucket(storage: CenterBucketApi, establishmentId: string): Promise<"created" | "updated"> {
  if (!UUID.test(establishmentId)) throw new Error("forbidden");
  const options = centerBucketOptions();
  const created = await storage.createBucket(establishmentId, options);
  if (!created.error) return "created";
  if (!bucketAlreadyExists(created.error)) throw new Error("forbidden");
  const updated = await storage.updateBucket(establishmentId, options);
  if (updated.error) throw new Error("forbidden");
  return "updated";
}
