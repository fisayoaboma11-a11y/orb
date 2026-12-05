import { isIP } from "node:net";
import { getServiceIdAuthEmail } from "../../../../lib/service-id-auth";

function jsonResponse(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function getVercelLocationPart(request, headerName) {
  const rawValue = request.headers.get(headerName);
  if (!rawValue) return null;

  let value = rawValue;
  try {
    value = decodeURIComponent(rawValue);
  } catch {
    value = rawValue;
  }
  const normalized = value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 100);
  return normalized && !/^(?:unknown|n\/a|none)$/i.test(normalized) ? normalized : null;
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

  if (request.headers.has("x-vercel-id")) {
    const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
    const clientIp = isIP(forwardedIp) ? forwardedIp : null;
    const sessionMetadata = {
      p_client_ip: clientIp,
      p_location_city: getVercelLocationPart(request, "x-vercel-ip-city"),
      p_location_region: getVercelLocationPart(request, "x-vercel-ip-country-region"),
      p_location_country: getVercelLocationPart(request, "x-vercel-ip-country"),
    };

    if (Object.values(sessionMetadata).some(Boolean)) {
      try {
        const metadataResponse = await fetch(`${projectUrl}/rest/v1/rpc/orbit_record_my_auth_session_metadata`, {
          method: "POST",
          cache: "no-store",
          signal: AbortSignal.timeout(3000),
          headers: {
            apikey: publishableKey,
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(sessionMetadata),
        });
        if (!metadataResponse.ok) {
          console.error("Session IP and location metadata could not be saved.", {
            status: metadataResponse.status,
          });
        }
      } catch {
        console.error("Session IP and location metadata could not be saved because Supabase is unavailable.");
      }
    }
  }

  return jsonResponse({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  });
}
