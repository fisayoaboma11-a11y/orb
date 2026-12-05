import { getServiceIdAuthEmail } from "../../../../../lib/service-id-auth";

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

  const accessToken = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!accessToken) {
    return jsonResponse({ error: "Your session could not be verified. Sign in again." }, 401);
  }

  let credentials;
  try {
    credentials = await request.json();
  } catch {
    return jsonResponse({ error: "Enter your six-digit access code." }, 400);
  }

  const accessCode = credentials?.accessCode;
  if (typeof accessCode !== "string" || !/^\d{6}$/.test(accessCode)) {
    return jsonResponse({ error: "Enter your six-digit access code." }, 400);
  }

  let userResponse;
  try {
    userResponse = await fetch(`${projectUrl}/auth/v1/user`, {
      cache: "no-store",
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch {
    return jsonResponse({ error: "Supabase authentication is unavailable. Try again shortly." }, 502);
  }

  if (!userResponse.ok) {
    return jsonResponse({ error: "Your session could not be verified. Sign in again." }, 401);
  }

  let authUser;
  try {
    authUser = await userResponse.json();
  } catch {
    return jsonResponse({ error: "Supabase returned an unreadable session response." }, 502);
  }

  const email = authUser?.email;
  const serviceIdSuffix = "@service-id.orbit.invalid";
  if (typeof email !== "string" || !email.endsWith(serviceIdSuffix)) {
    return jsonResponse({ error: "Access-code confirmation is unavailable for this account." }, 403);
  }

  const serviceId = email.slice(0, -serviceIdSuffix.length);
  const expectedEmail = getServiceIdAuthEmail(serviceId);
  if (!expectedEmail || expectedEmail !== email) {
    return jsonResponse({ error: "Access-code confirmation is unavailable for this account." }, 403);
  }

  let verificationResponse;
  try {
    verificationResponse = await fetch(`${projectUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      cache: "no-store",
      headers: {
        apikey: publishableKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password: accessCode }),
    });
  } catch {
    return jsonResponse({ error: "Supabase authentication is unavailable. Try again shortly." }, 502);
  }

  if (verificationResponse.status === 429) {
    return jsonResponse({ error: "Too many confirmation attempts. Wait a moment and try again." }, 429);
  }
  if ([400, 401, 422].includes(verificationResponse.status)) {
    return jsonResponse({ error: "The access code is incorrect." }, 401);
  }
  if (!verificationResponse.ok) {
    return jsonResponse({ error: "Supabase authentication is unavailable. Try again shortly." }, 502);
  }

  let verifiedSession;
  try {
    verifiedSession = await verificationResponse.json();
  } catch {
    return jsonResponse({ error: "Supabase returned an unreadable access-code response." }, 502);
  }
  if (typeof verifiedSession?.access_token !== "string" || typeof verifiedSession.refresh_token !== "string") {
    return jsonResponse({ error: "Supabase returned an incomplete access-code response." }, 502);
  }

  return jsonResponse({ verified: true });
}
