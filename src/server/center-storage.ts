import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ensureCenterBucket, type CenterBucketApi } from "@/lib/center-bucket";

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("missing_service_role");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function buckets(client: SupabaseClient): CenterBucketApi {
  return {
    createBucket: (id, options) => client.storage.createBucket(id, options),
    updateBucket: (id, options) => client.storage.updateBucket(id, options),
  };
}

export async function ensureCenterBucketOnHost(establishmentId: string) {
  const client = serviceClient();
  return ensureCenterBucket(buckets(client), establishmentId);
}

export async function alignAllCenterBuckets(): Promise<number> {
  const client = serviceClient();
  const listed = await client.from("establishments").select("id");
  if (listed.error || !listed.data) throw new Error("forbidden");
  for (const row of listed.data) {
    await ensureCenterBucket(buckets(client), String(row.id));
  }
  return listed.data.length;
}

export async function uploadCenterLogo(
  establishmentId: string,
  filename: "logo.png" | "logo.svg",
  body: Buffer,
  mime: "image/png" | "image/svg+xml",
) {
  const client = serviceClient();
  await ensureCenterBucket(buckets(client), establishmentId);
  const uploaded = await client.storage.from(establishmentId).upload(filename, body, {
    upsert: true,
    contentType: mime,
  });
  if (uploaded.error) throw new Error("forbidden");
  const other = filename === "logo.svg" ? "logo.png" : "logo.svg";
  await client.storage.from(establishmentId).remove([other]);
}

export async function removeCenterLogoFiles(establishmentId: string) {
  const client = serviceClient();
  const removed = await client.storage.from(establishmentId).remove(["logo.png", "logo.svg"]);
  if (removed.error && !/not found|does not exist/i.test(removed.error.message)) throw new Error("forbidden");
}

export async function downloadCenterLogo(establishmentId: string, filename: "logo.png" | "logo.svg") {
  const client = serviceClient();
  const downloaded = await client.storage.from(establishmentId).download(filename);
  if (downloaded.error || !downloaded.data) return null;
  return new Uint8Array(await downloaded.data.arrayBuffer());
}
