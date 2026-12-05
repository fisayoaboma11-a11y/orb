import { isIP } from "node:net";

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

export function getSessionRequestMetadata(request) {
  const ipCandidates = [
    request.headers.get("x-forwarded-for")?.split(",")[0].trim(),
    request.headers.get("x-real-ip")?.trim(),
  ];
  const clientIp = ipCandidates.find((candidate) => candidate && isIP(candidate)) || null;

  return {
    p_client_ip: clientIp,
    p_location_city: getVercelLocationPart(request, "x-vercel-ip-city"),
    p_location_region: getVercelLocationPart(request, "x-vercel-ip-country-region"),
    p_location_country: getVercelLocationPart(request, "x-vercel-ip-country"),
  };
}

export async function recordSessionMetadata(projectUrl, publishableKey, accessToken, metadata) {
  const response = await fetch(`${projectUrl}/rest/v1/rpc/orbit_record_my_auth_session_metadata`, {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(3000),
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(metadata),
  });

  if (!response.ok) {
    throw new Error(`Session metadata was rejected (HTTP ${response.status}).`);
  }
  const saved = await response.json();
  if (saved !== true) throw new Error("Supabase did not confirm that session metadata was saved.");
}
