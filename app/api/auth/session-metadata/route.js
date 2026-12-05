import { getSessionRequestMetadata, recordSessionMetadata } from "../../../../lib/session-metadata";

function jsonResponse(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request) {
  const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const accessToken = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!projectUrl || !publishableKey) {
    return jsonResponse({ error: "Supabase session tracking is not configured." }, 503);
  }
  if (!accessToken) {
    return jsonResponse({ error: "Sign in again to update this device's session details." }, 401);
  }

  const metadata = getSessionRequestMetadata(request);
  if (!Object.values(metadata).some(Boolean)) return jsonResponse({ saved: false });

  try {
    await recordSessionMetadata(projectUrl, publishableKey, accessToken, metadata);
    return jsonResponse({ saved: true });
  } catch (caughtError) {
    console.error("Current device IP and location metadata could not be saved.", {
      error: caughtError instanceof Error ? caughtError.message : "Unknown metadata error.",
    });
    return jsonResponse({ error: "Current device IP and location details could not be saved." }, 502);
  }
}
