import { describe, expect, it, vi } from "vitest";
import { LOGO_MAX_BYTES } from "./logo";
import { centerBucketOptions, ensureCenterBucket, type CenterBucketApi } from "./center-bucket";

const CENTER = "10000000-0000-4000-8000-000000000001";

function api(overrides: Partial<CenterBucketApi> = {}): CenterBucketApi {
  return {
    createBucket: vi.fn(async () => ({ error: null })),
    updateBucket: vi.fn(async () => ({ error: null })),
    ...overrides,
  };
}

describe("center logo buckets", () => {
  it("keeps the bucket private, capped at 1 Mo, and limited to the logo types", () => {
    expect(centerBucketOptions()).toEqual({
      public: false,
      fileSizeLimit: LOGO_MAX_BYTES,
      allowedMimeTypes: ["image/png", "image/jpeg", "image/svg+xml", "image/webp"],
    });
    expect(LOGO_MAX_BYTES).toBe(1_000_000);
  });

  it("creates a missing bucket with those limits", async () => {
    const storage = api();
    await expect(ensureCenterBucket(storage, CENTER)).resolves.toBe("created");
    expect(storage.createBucket).toHaveBeenCalledWith(CENTER, centerBucketOptions());
    expect(storage.updateBucket).not.toHaveBeenCalled();
  });

  it("updates an existing bucket instead of failing", async () => {
    const storage = api({
      createBucket: vi.fn(async () => ({ error: { message: "The resource already exists", status: 409, statusCode: "409" } })),
    });
    await expect(ensureCenterBucket(storage, CENTER)).resolves.toBe("updated");
    expect(storage.updateBucket).toHaveBeenCalledWith(CENTER, centerBucketOptions());
  });

  it("leaves the bucket untouched when the id is not a center uuid", async () => {
    const storage = api();
    await expect(ensureCenterBucket(storage, "center-logo")).rejects.toThrow("forbidden");
    expect(storage.createBucket).not.toHaveBeenCalled();
  });

  it("reports a failed update", async () => {
    const storage = api({
      createBucket: vi.fn(async () => ({ error: { message: "duplicate key" } })),
      updateBucket: vi.fn(async () => ({ error: { message: "permission denied" } })),
    });
    await expect(ensureCenterBucket(storage, CENTER)).rejects.toThrow("forbidden");
  });
});
