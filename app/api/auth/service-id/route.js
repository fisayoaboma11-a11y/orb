import { getServiceIdAuthEmail } from "../../../../lib/service-id-auth";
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

  if (!projectUrl || !publishableKey) {
    return jsonResponse({ error: "Supabase authentication is not configured." }, 503);
  }

  let credentials;
  try {
    credentials = await request.json();
  } catch {
    return jsonResponse({ error: "Enter a Service ID and access code." }, 400);
  }

  const email = getServiceIdAuthEmail(credentials?.serviceId);
  const accessCode = credentials?.accessCode;
  if (!email || typeof accessCode !== "string" || !/^\d{6}$/.test(accessCode)) {
    return jsonResponse({ error: "Enter a valid Service ID and six-digit access code." }, 400);
  }

  const browserUserAgent = (request.headers.get("user-agent") || "Orbit Web")
    .replace(/[^\x20-\x7e]/g, " ")
    .slice(0, 512);
  const deviceModel = typeof credentials?.deviceModel === "string"
    ? credentials.deviceModel.trim().replace(/[^A-Za-z0-9 .()+_-]/g, "").slice(0, 48).replace(/\s+/g, "_")
    : "";
  const sessionUserAgent = `${browserUserAgent}${deviceModel ? ` OrbitDeviceModel/${deviceModel}` : ""}`;
  let authResponse;
  try {
    authResponse = await fetch(`${projectUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      cache: "no-store",
      headers: {
        apikey: publishableKey,
        "Content-Type": "application/json",
        "User-Agent": sessionUserAgent,
      },
      body: JSON.stringify({ email, password: accessCode }),
    });
  } catch {
    return jsonResponse({ error: "Supabase sign-in is unavailable. Try again shortly." }, 502);
  }

  if (!authResponse.ok) {
    if (authResponse.status === 429) {
      return jsonResponse({ error: "Too many sign-in attempts. Wait a moment and try again." }, 429);
    }
    if ([400, 401, 422].includes(authResponse.status)) {
      return jsonResponse({ error: "That Service ID or access code is incorrect." }, 401);
    }
    return jsonResponse({ error: "Supabase sign-in is unavailable. Try again shortly." }, 502);
  }

  let session;
  try {
    session = await authResponse.json();
  } catch {
    return jsonResponse({ error: "Supabase returned an unreadable sign-in response." }, 502);
  }

  if (typeof session.access_token !== "string" || typeof session.refresh_token !== "string") {
    return jsonResponse({ error: "Supabase returned an incomplete sign-in response." }, 502);
  }

  const sessionMetadata = getSessionRequestMetadata(request);
  if (Object.values(sessionMetadata).some(Boolean)) {
    try {
      await recordSessionMetadata(projectUrl, publishableKey, session.access_token, sessionMetadata);
    } catch (caughtError) {
      console.error("Session IP and location metadata could not be saved.", {
        error: caughtError instanceof Error ? caughtError.message : "Unknown metadata error.",
      });
    }
  }

  return jsonResponse({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  });
}
