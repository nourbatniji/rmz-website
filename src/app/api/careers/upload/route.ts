import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { clientKey, tooMany } from "@/lib/careers-limit";

/**
 * Token endpoint for the Careers forms' PDF (browser → Vercel Blob, so the 4.5 MB function limit does not apply). Open to visitors, so it
 * only allows PDFs up to 20 MB under applications/, with a random suffix, and a few tokens per address. Files are public Blob links
 * that nobody can guess; the link is sent with the application to the dashboard's Messages.
 */
const SAFE_PATH = /^applications\/[A-Za-z0-9._-]{1,120}\.pdf$/i;
const MAX_BYTES = 20 * 1024 * 1024;

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json()) as HandleUploadBody;
    if (body.type === "blob.generate-client-token" && tooMany(`upload:${clientKey(request)}`, 6, 10 * 60_000)) {
      return Response.json({ error: "Too many uploads. Please try again in a few minutes." }, { status: 429 });
    }
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!SAFE_PATH.test(pathname)) throw new Error("Invalid file name.");
        return { allowedContentTypes: ["application/pdf"], maximumSizeInBytes: MAX_BYTES, addRandomSuffix: true };
      },
    });
    return Response.json(json);
  } catch {
    return Response.json({ error: "Upload not allowed." }, { status: 400 });
  }
}
