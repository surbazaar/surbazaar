"use client";

import * as tus from "tus-js-client";
import { createClient } from "@/lib/supabase/client";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
// Same host the app already uses for storage (its CORS setup is proven in production).
const TUS_ENDPOINT = `${SUPABASE_URL}/storage/v1/upload/resumable`;
const CHUNK = 6 * 1024 * 1024; // Supabase requires exactly 6 MB chunks

/**
 * Uploads a file to Supabase Storage in 6 MB resumable chunks, so slow or flaky
 * connections retry instead of hanging. Calls onProgress with 0–100.
 */
export async function uploadResumable(
  bucket: string,
  path: string,
  file: File,
  contentType: string,
  onProgress?: (pct: number) => void,
  upsert = false,
): Promise<void> {
  const sb = createClient();
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Your session expired. Please sign in again.");

  await new Promise<void>((resolve, reject) => {
    const upload = new tus.Upload(file, {
      endpoint: TUS_ENDPOINT,
      retryDelays: [0, 2000, 5000, 10000, 20000, 30000],
      headers: {
        authorization: `Bearer ${token}`,
        apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        "x-upsert": upsert ? "true" : "false",
      },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      chunkSize: CHUNK,
      metadata: { bucketName: bucket, objectName: path, contentType, cacheControl: "3600" },
      onError: (err) => {
        const body = (err as tus.DetailedError).originalResponse?.getBody?.() ?? "";
        let msg = err.message;
        if (/exceeded the maximum allowed size|Payload too large|413/i.test(body + msg)) {
          msg = "File is too large (max 200 MB for masters and stems, 20 MB for previews and artwork).";
        } else if (/mime type|invalid_mime/i.test(body)) {
          msg = "This file type isn't allowed here.";
        } else if (body) {
          try {
            msg = JSON.parse(body).message ?? msg;
          } catch {
            /* keep tus message */
          }
        }
        reject(new Error(msg));
      },
      onProgress: (sent, total) => onProgress?.(total ? Math.round((sent / total) * 100) : 0),
      onSuccess: () => resolve(),
    });
    // Resume an earlier interrupted upload of the same file if there is one.
    upload.findPreviousUploads().then((prev) => {
      if (prev.length) upload.resumeFromPreviousUpload(prev[0]);
      upload.start();
    });
  });
}
