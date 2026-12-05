"use client";

import Link from "next/link";
import { Camera, Check, Copy, ShieldCheck, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AppIcon } from "../dashboard-components";
import { useDashboard } from "../dashboard-context";
import ScrollReveal from "../../scroll-reveal";
import OneTimeCodeInput from "../../one-time-code-input";
import { getSupabaseClient } from "../../../lib/supabase-client";

const maxProfilePhotoBytes = 5 * 1024 * 1024;

function makeAuthenticatorQrDataUrl(value) {
  let svg = value.trim();
  if (svg.startsWith("data:image/svg+xml")) {
    const commaIndex = svg.indexOf(",");
    if (commaIndex < 0) throw new Error("Supabase returned an invalid authenticator QR code.");

    const metadata = svg.slice(0, commaIndex);
    const payload = svg.slice(commaIndex + 1);
    if (metadata.endsWith(";base64")) {
      const binary = atob(payload);
      svg = new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0)));
    } else {
      svg = payload.startsWith("<") ? payload : decodeURIComponent(payload);
    }
  } else if (svg.startsWith("%3C") || svg.startsWith("%3c")) {
    svg = decodeURIComponent(svg);
  }

  if (!/<svg\b/i.test(svg)) throw new Error("Supabase returned an invalid authenticator QR code.");

  const bytes = new TextEncoder().encode(svg);
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

function getSessionDeviceInfo(userAgent) {
  if (typeof userAgent !== "string" || !userAgent.trim()) {
    return {
      browserName: "Browser details unavailable",
      deviceName: "Device details unavailable",
      operatingSystem: "OS unavailable",
      deviceType: "Device type unavailable",
    };
  }

  const agent = userAgent.toLowerCase();
  const hintedModel = userAgent.match(/\bOrbitDeviceModel\/([\w.+-]+)/i)?.[1]?.replace(/_/g, " ");
  const androidModel = userAgent.match(/Android[^;)]*;\s*([^;)]+)/i)?.[1]
    ?.replace(/\s+Build\/.*$/i, "")
    .trim();
  const model = hintedModel || androidModel;
  const modelIsGeneric = !model || /^(?:k|wv|arm64|x86_64|unknown|generic)$/i.test(model);
  const formatModelName = (value) => {
    const cleanModel = value.replace(/\s+Build\/.*$/i, "").trim().slice(0, 48);
    if (/^sm-/i.test(cleanModel)) return `Samsung ${cleanModel}`;
    if (/^pixel\b/i.test(cleanModel)) return `Google ${cleanModel}`;
    if (/^(?:redmi|poco|mi\s)/i.test(cleanModel)) return `Xiaomi ${cleanModel}`;
    return cleanModel;
  };
  const browserName = /edg\w*\//.test(agent)
    ? "Microsoft Edge"
    : /opr\//.test(agent) || /opera/.test(agent)
      ? "Opera"
      : /vivaldi\//.test(agent)
        ? "Vivaldi"
        : /firefox|fxios/.test(agent)
          ? "Firefox"
          : /samsungbrowser/.test(agent)
            ? "Samsung Internet"
            : /chrome|crios/.test(agent)
              ? "Google Chrome"
              : /safari/.test(agent)
                ? "Safari"
                : "Browser details unavailable";
  const operatingSystem = /iphone|ipad|ipod/.test(agent)
    ? "iOS"
    : /android/.test(agent)
      ? "Android"
      : /windows/.test(agent)
        ? "Windows"
        : /macintosh|mac os|macintel/.test(agent)
          ? "macOS"
          : /cros/.test(agent)
            ? "ChromeOS"
            : /linux/.test(agent)
                ? "Linux"
                : "OS unavailable";
  const deviceType = /ipad|tablet/.test(agent)
    ? "Tablet"
    : /iphone|ipod|mobile/.test(agent)
      ? "Phone"
      : /android/.test(agent)
        ? "Android device"
        : /cros/.test(agent)
          ? "Laptop"
          : /macintosh|mac os|macintel|windows|linux/.test(agent)
            ? "Computer"
            : "Device type unavailable";

  let deviceName = "Device details unavailable";
  if (/iphone/.test(agent)) {
    deviceName = !modelIsGeneric && !/^iphone$/i.test(model)
      ? `iPhone (${formatModelName(model)})`
      : "iPhone";
  } else if (/ipad/.test(agent)) {
    deviceName = "iPad";
  } else if (/ipod/.test(agent)) {
    deviceName = "iPod touch";
  } else if (/android/.test(agent)) {
    if (!modelIsGeneric) {
      deviceName = formatModelName(model);
    } else {
      deviceName = /mobile/.test(agent) ? "Android phone" : "Android device";
    }
  } else if (!modelIsGeneric) {
    deviceName = formatModelName(model);
  } else if (/cros/.test(agent)) {
    deviceName = "Chromebook";
  } else if (/macintosh|mac os|macintel/.test(agent)) {
    deviceName = "Mac";
  } else if (/windows/.test(agent)) {
    deviceName = "Windows PC";
  } else if (/linux/.test(agent)) {
    deviceName = "Linux computer";
  } else if (/tablet/.test(agent)) {
    deviceName = "Tablet";
  } else if (/mobile/.test(agent)) {
    deviceName = "Mobile device";
  } else if (/desktop/.test(agent)) {
    deviceName = "Desktop computer";
  }

  return { browserName, deviceName, operatingSystem, deviceType };
}

function formatSessionTime(value) {
  if (typeof value !== "string") return "Unknown";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown" : date.toLocaleString();
}

function decodeImageFile(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("This image could not be opened. Try a different file."));
    };
    image.src = objectUrl;
  });
}

function encodeProfilePhoto(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Your browser could not prepare this image. Try another file."));
        return;
      }
      if (blob.size > maxProfilePhotoBytes) {
        reject(new Error("This photo could not be compressed enough to save. Choose a simpler image."));
        return;
      }
      resolve(blob);
    }, "image/jpeg", 0.82);
  });
}

function ProfileField({
  autoComplete,
  fullWidth = false,
  id,
  label,
  onChange,
  placeholder,
  readOnly,
  type = "text",
  value,
}) {
  return (
    <div className={`profile-editable-field${fullWidth ? " profile-field-full" : ""}`}>
      <label htmlFor={id}>{label}</label>
      <div className="profile-field-control">
        <input
          autoComplete={autoComplete}
          id={id}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          readOnly={readOnly}
          type={type}
          value={value}
        />
      </div>
    </div>
  );
}

async function verifyCardControlPin(pin) {
  const { data: sessionData, error: sessionError } = await getSupabaseClient().auth.getSession();
  if (sessionError) throw new Error(`Your sign-in could not be verified: ${sessionError.message}`);
  if (!sessionData.session?.access_token) throw new Error("Your session has expired. Sign in again.");

  const response = await fetch("/api/card-control-pin", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${sessionData.session.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ pin }),
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("PIN verification returned an unreadable response.");
  }
  if (!response.ok) {
    throw new Error(typeof result.error === "string" ? result.error : "PIN verification failed.");
  }
  if (result.verified !== true) throw new Error("PIN verification could not be completed.");
}

export default function ProfilePage() {
  const {
    user,
    profileImage,
    personalProfile,
    savePersonalProfile,
    uploadProfilePhoto,
    removeProfilePhoto,
    balancesVisible,
    setBalancesVisible,
    requestSignOut,
  } = useDashboard();
  const photoInputRef = useRef(null);
  const profileEditPinTriggerRef = useRef(null);
  const profileEditPinDialogRef = useRef(null);
  const authenticatorRemoveTriggerRef = useRef(null);
  const authenticatorRemoveDialogRef = useRef(null);
  const authenticatorLinkTriggerRef = useRef(null);
  const authenticatorLinkDialogRef = useRef(null);
  const sessionConfirmationTriggerRef = useRef(null);
  const sessionConfirmationDialogRef = useRef(null);
  const sessionPinTriggerRef = useRef(null);
  const sessionPinDialogRef = useRef(null);
  const sessionPinFallbackRef = useRef(null);
  const revokingSessionIdRef = useRef("");
  const [authenticatorRemovalOpen, setAuthenticatorRemovalOpen] = useState(false);
  const [authenticatorRemovalBusy, setAuthenticatorRemovalBusy] = useState(false);
  const [authenticatorRemovalCode, setAuthenticatorRemovalCode] = useState("");
  const [authenticatorRemovalError, setAuthenticatorRemovalError] = useState("");
  const [authenticatorRemovalFactorId, setAuthenticatorRemovalFactorId] = useState("");
  const [authenticatorLinkPinOpen, setAuthenticatorLinkPinOpen] = useState(false);
  const [authenticatorLinkPin, setAuthenticatorLinkPin] = useState("");
  const [authenticatorLinkPinError, setAuthenticatorLinkPinError] = useState("");
  const [authenticatorLinkPinBusy, setAuthenticatorLinkPinBusy] = useState(false);
  const [authenticatorLinkDeviceName, setAuthenticatorLinkDeviceName] = useState("Linked device");
  const [authSessions, setAuthSessions] = useState([]);
  const [authSessionsLoading, setAuthSessionsLoading] = useState(true);
  const [authSessionsError, setAuthSessionsError] = useState("");
  const [authSessionsMetadataWarning, setAuthSessionsMetadataWarning] = useState("");
  const [authSessionsMessage, setAuthSessionsMessage] = useState("");
  const [revokingSessionId, setRevokingSessionId] = useState("");
  const [sessionToConfirm, setSessionToConfirm] = useState(null);
  const [signOutAllConfirmOpen, setSignOutAllConfirmOpen] = useState(false);
  const [signingOutAll, setSigningOutAll] = useState(false);
  const [sessionPinAction, setSessionPinAction] = useState(null);
  const [sessionPin, setSessionPin] = useState("");
  const [sessionPinError, setSessionPinError] = useState("");
  const [sessionPinBusy, setSessionPinBusy] = useState(false);
  const profileFields = {
    legalName: personalProfile?.legalName || "",
    email: personalProfile?.email || "",
    phone: personalProfile?.phone || "",
    dateOfBirth: personalProfile?.dateOfBirth || "",
    address: personalProfile?.address || "",
    addressExtra: personalProfile?.addressExtra || "",
    city: personalProfile?.city || "",
    region: personalProfile?.region || "",
    postalCode: personalProfile?.postalCode || "",
    country: personalProfile?.country || "",
  };
  const [profileEditingUnlocked, setProfileEditingUnlocked] = useState(false);
  const [profileDraft, setProfileDraft] = useState({
    displayName: user || "",
    ...profileFields,
  });
  const [profileEditPinOpen, setProfileEditPinOpen] = useState(false);
  const [profileEditPin, setProfileEditPin] = useState("");
  const [profileEditPinError, setProfileEditPinError] = useState("");
  const [profileEditPinBusy, setProfileEditPinBusy] = useState(false);
  const [profileEditSaving, setProfileEditSaving] = useState(false);
  const [profileEditError, setProfileEditError] = useState("");
  const [profileEditMessage, setProfileEditMessage] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [photoMessage, setPhotoMessage] = useState("");
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [authenticatorEnabled, setAuthenticatorEnabled] = useState(false);
  const [authenticatorLoading, setAuthenticatorLoading] = useState(true);
  const [authenticatorStatusLoaded, setAuthenticatorStatusLoaded] = useState(false);
  const [authenticatorBusy, setAuthenticatorBusy] = useState(false);
  const [authenticatorFactorId, setAuthenticatorFactorId] = useState("");
  const [authenticatorFactors, setAuthenticatorFactors] = useState([]);
  const [authenticatorSetup, setAuthenticatorSetup] = useState(null);
  const [authenticatorCode, setAuthenticatorCode] = useState("");
  const [authenticatorError, setAuthenticatorError] = useState("");
  const [authenticatorMessage, setAuthenticatorMessage] = useState("");
  const [secretCopied, setSecretCopied] = useState(false);

  useEffect(() => {
    if (profileEditingUnlocked) return;
    setProfileDraft({
      displayName: user || "",
      legalName: personalProfile?.legalName || "",
      email: personalProfile?.email || "",
      phone: personalProfile?.phone || "",
      dateOfBirth: personalProfile?.dateOfBirth || "",
      address: personalProfile?.address || "",
      addressExtra: personalProfile?.addressExtra || "",
      city: personalProfile?.city || "",
      region: personalProfile?.region || "",
      postalCode: personalProfile?.postalCode || "",
      country: personalProfile?.country || "",
    });
  }, [personalProfile, profileEditingUnlocked, user]);

  useEffect(() => {
    if (!profileEditPinOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    profileEditPinDialogRef.current?.querySelector(".totp-code-inputs input")?.focus();

    function handleProfileEditPinKeyDown(event) {
      if (event.key === "Escape" && !profileEditPinBusy) closeProfileEditPin();
      if (event.key === "Tab") {
        const focusable = profileEditPinDialogRef.current?.querySelectorAll("button:not(:disabled), input:not(:disabled)");
        const first = focusable?.[0];
        const last = focusable?.[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }

    document.addEventListener("keydown", handleProfileEditPinKeyDown);
    return () => {
      document.removeEventListener("keydown", handleProfileEditPinKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [profileEditPinBusy, profileEditPinOpen]);

  useEffect(() => {
    let active = true;

    async function loadAuthenticatorFactors() {
      try {
        const { data, error } = await getSupabaseClient().auth.mfa.listFactors();
        if (error) throw error;

        const verifiedFactor = data.totp?.find((factor) => factor.status === "verified");
        const pendingFactor = data.all?.find((factor) => (
          factor.factor_type === "totp" && factor.status === "unverified"
        ));
        if (active) {
          setAuthenticatorEnabled(Boolean(verifiedFactor));
          setAuthenticatorFactors(data.totp.filter((factor) => factor.status === "verified"));
          setAuthenticatorFactorId(verifiedFactor?.id || pendingFactor?.id || "");
          setAuthenticatorStatusLoaded(true);
        }
      } catch (caughtError) {
        if (active) {
          setAuthenticatorError(caughtError instanceof Error
            ? `Authenticator status could not be loaded: ${caughtError.message}`
            : "Authenticator status could not be loaded.");
        }
      } finally {
        if (active) setAuthenticatorLoading(false);
      }
    }

    void loadAuthenticatorFactors();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void refreshAuthSessions(() => active);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!authenticatorRemovalOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    authenticatorRemoveDialogRef.current?.querySelector("input")?.focus();

    function handleAuthenticatorRemovalKeyDown(event) {
      if (event.key === "Escape" && !authenticatorRemovalBusy) {
        closeAuthenticatorRemoval();
      }
      if (event.key === "Tab") {
        const focusable = authenticatorRemoveDialogRef.current?.querySelectorAll("button:not(:disabled), input:not(:disabled)");
        const first = focusable?.[0];
        const last = focusable?.[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }

    document.addEventListener("keydown", handleAuthenticatorRemovalKeyDown);
    return () => {
      document.removeEventListener("keydown", handleAuthenticatorRemovalKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [authenticatorRemovalBusy, authenticatorRemovalOpen]);

  useEffect(() => {
    if (!authenticatorLinkPinOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    authenticatorLinkDialogRef.current?.querySelector(".totp-code-inputs input")?.focus();

    function handleAuthenticatorLinkKeyDown(event) {
      if (event.key === "Escape" && !authenticatorLinkPinBusy) {
        closeAuthenticatorLinkPin();
      }
      if (event.key === "Tab") {
        const focusable = authenticatorLinkDialogRef.current?.querySelectorAll("button:not(:disabled), input:not(:disabled)");
        const first = focusable?.[0];
        const last = focusable?.[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }

    document.addEventListener("keydown", handleAuthenticatorLinkKeyDown);
    return () => {
      document.removeEventListener("keydown", handleAuthenticatorLinkKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [authenticatorLinkPinBusy, authenticatorLinkPinOpen]);

  useEffect(() => {
    if (!sessionPinAction) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sessionPinDialogRef.current?.querySelector(".totp-code-inputs input")?.focus();

    function handleSessionPinKeyDown(event) {
      if (event.key === "Escape" && !sessionPinBusy) {
        closeSessionPin();
      }
      if (event.key === "Tab") {
        const focusable = sessionPinDialogRef.current?.querySelectorAll("button:not(:disabled), input:not(:disabled)");
        const first = focusable?.[0];
        const last = focusable?.[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }

    document.addEventListener("keydown", handleSessionPinKeyDown);
    return () => {
      document.removeEventListener("keydown", handleSessionPinKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [sessionPinAction, sessionPinBusy]);

  useEffect(() => {
    if (!sessionToConfirm) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sessionConfirmationDialogRef.current?.querySelector("button:not(:disabled)")?.focus();

    function handleSessionConfirmationKeyDown(event) {
      if (event.key === "Escape" && !revokingSessionIdRef.current) {
        setSessionToConfirm(null);
      }
      if (event.key === "Tab") {
        const focusable = sessionConfirmationDialogRef.current?.querySelectorAll("button:not(:disabled)");
        const first = focusable?.[0];
        const last = focusable?.[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }

    document.addEventListener("keydown", handleSessionConfirmationKeyDown);
    return () => {
      document.removeEventListener("keydown", handleSessionConfirmationKeyDown);
      document.body.style.overflow = previousOverflow;
      sessionConfirmationTriggerRef.current?.focus();
    };
  }, [sessionToConfirm]);

  async function loadAuthSessions(isCurrent = () => true) {
    setAuthSessionsLoading(true);
    setAuthSessionsError("");
    try {
      const { data, error } = await getSupabaseClient().rpc("orbit_list_my_auth_sessions_v2");
      if (error) {
        if (error.code === "PGRST202" || error.code === "PGRST203") {
          throw new Error("Session location tracking is not installed yet. Apply supabase/migrations/20261205062200_orbit_auth_session_metadata.sql in Supabase, then refresh.");
        }
        throw new Error(`Sessions could not be loaded: ${error.message}`);
      }
      if (!Array.isArray(data)) throw new Error("Supabase returned an invalid session list.");

      const sessions = data.map((session) => {
        if (typeof session?.session_id !== "string" || typeof session.is_current !== "boolean") {
          throw new Error("Supabase returned an invalid session record.");
        }
        return {
          sessionId: session.session_id,
          createdAt: typeof session.created_at === "string" ? session.created_at : null,
          lastActiveAt: typeof session.last_active_at === "string" ? session.last_active_at : null,
          userAgent: typeof session.user_agent === "string" ? session.user_agent : null,
          ipAddress: typeof session.ip_address === "string" ? session.ip_address : null,
          isCurrent: session.is_current,
          locationCity: typeof session.location_city === "string" ? session.location_city : null,
          locationRegion: typeof session.location_region === "string" ? session.location_region : null,
          locationCountry: typeof session.location_country === "string" ? session.location_country : null,
        };
      });

      if (isCurrent()) setAuthSessions(sessions);
    } catch (caughtError) {
      if (isCurrent()) {
        setAuthSessionsError(caughtError instanceof Error
          ? caughtError.message
          : "Sessions could not be loaded.");
      }
    } finally {
      if (isCurrent()) setAuthSessionsLoading(false);
    }
  }

  async function refreshAuthSessions(isCurrent = () => true) {
    setAuthSessionsMetadataWarning("");
    let metadataWarning = "";
    try {
      const { data, error } = await getSupabaseClient().auth.getSession();
      if (error) throw error;
      if (!data.session?.access_token) throw new Error("The current sign-in could not be verified.");

      const response = await fetch("/api/auth/session-metadata", {
        method: "POST",
        cache: "no-store",
        headers: { Authorization: `Bearer ${data.session.access_token}` },
      });
      if (!response.ok) throw new Error("The session metadata endpoint returned an error.");
      const metadataResult = await response.json();
      if (metadataResult.saved !== true) {
        metadataWarning = "Vercel did not provide IP or location details for this refresh; unavailable fields cannot be filled in.";
      }
    } catch {
      metadataWarning = "This device’s IP and location could not be refreshed. Check that the latest Supabase session metadata migration is applied.";
    }

    await loadAuthSessions(isCurrent);
    if (isCurrent() && metadataWarning) setAuthSessionsMetadataWarning(metadataWarning);
  }

  async function revokeAuthSession(session) {
    setAuthSessionsError("");
    setAuthSessionsMessage("");
    revokingSessionIdRef.current = session.sessionId;
    setRevokingSessionId(session.sessionId);
    try {
      const supabase = getSupabaseClient();
      const { data: revoked, error } = await supabase.rpc("orbit_revoke_my_auth_session", {
        target_session_id: session.sessionId,
      });
      if (error) throw new Error(`Session could not be removed: ${error.message}`);
      if (revoked !== true) throw new Error("That session is no longer active. Refresh the session list.");

      if (session.isCurrent) {
        const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
        const { data: currentSession, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw new Error(`The current session was removed but could not be checked: ${sessionError.message}`);
        if (currentSession.session) {
          throw new Error(signOutError?.message || "The current device could not be signed out.");
        }
        setSessionToConfirm(null);
        return;
      }

      setSessionToConfirm(null);
      setAuthSessionsMessage("The device will be signed out within a few seconds while online, or when it reconnects.");
      await loadAuthSessions();
    } catch (caughtError) {
      setAuthSessionsError(caughtError instanceof Error
        ? caughtError.message
        : "Session could not be removed.");
    } finally {
      revokingSessionIdRef.current = "";
      setRevokingSessionId("");
    }
  }

  function requestSessionPin(action) {
    sessionPinTriggerRef.current = action.type === "all"
      ? sessionPinFallbackRef.current
      : sessionConfirmationTriggerRef.current;
    setSessionPin("");
    setSessionPinError("");
    setSessionToConfirm(null);
    setSignOutAllConfirmOpen(false);
    setSessionPinAction(action);
  }

  function closeSessionPin() {
    if (sessionPinBusy) return;
    setSessionPinAction(null);
    setSessionPin("");
    setSessionPinError("");
    window.requestAnimationFrame(() => {
      if (sessionPinTriggerRef.current?.isConnected) {
        sessionPinTriggerRef.current.focus();
      } else {
        sessionPinFallbackRef.current?.focus();
      }
    });
  }

  async function confirmSessionPin(event) {
    event.preventDefault();
    setSessionPinError("");
    if (!/^\d{4}$/.test(sessionPin)) {
      setSessionPinError("Enter the four-digit card PIN.");
      return;
    }
    if (!sessionPinAction) return;

    setSessionPinBusy(true);
    try {
      await verifyCardControlPin(sessionPin);
      const action = sessionPinAction;
      setSessionPinAction(null);
      setSessionPin("");
      if (action.type === "all") {
        await signOutAllSessions();
      } else {
        await revokeAuthSession(action.session);
      }
    } catch (caughtError) {
      setSessionPinError(caughtError instanceof Error
        ? caughtError.message
        : "PIN verification is unavailable.");
    } finally {
      setSessionPinBusy(false);
    }
  }

  async function signOutAllSessions() {
    setAuthSessionsError("");
    setAuthSessionsMessage("");
    setSigningOutAll(true);
    try {
      const { error } = await getSupabaseClient().auth.signOut({ scope: "global" });
      if (error) throw new Error(`All devices could not be signed out: ${error.message}`);
      setSignOutAllConfirmOpen(false);
    } catch (caughtError) {
      setAuthSessionsError(caughtError instanceof Error
        ? caughtError.message
        : "All devices could not be signed out.");
    } finally {
      setSigningOutAll(false);
    }
  }

  function openProfileEditPin(event) {
    profileEditPinTriggerRef.current = event.currentTarget;
    setProfileEditPin("");
    setProfileEditPinError("");
    setProfileEditPinOpen(true);
  }

  function closeProfileEditPin() {
    if (profileEditPinBusy) return;
    setProfileEditPinOpen(false);
    setProfileEditPin("");
    setProfileEditPinError("");
    window.requestAnimationFrame(() => profileEditPinTriggerRef.current?.focus());
  }

  async function unlockProfileEditing(event) {
    event.preventDefault();
    setProfileEditPinError("");
    if (!/^\d{4}$/.test(profileEditPin)) {
      setProfileEditPinError("Enter the four-digit card PIN.");
      return;
    }

    setProfileEditPinBusy(true);
    try {
      await verifyCardControlPin(profileEditPin);
      setProfileDraft({ displayName: user || "", ...profileFields });
      setProfileEditingUnlocked(true);
      setProfileEditMessage("");
      setProfileEditError("");
      setProfileEditPinOpen(false);
      setProfileEditPin("");
      window.requestAnimationFrame(() => document.getElementById("profile-display-name")?.focus());
    } catch (caughtError) {
      setProfileEditPinError(caughtError instanceof Error
        ? caughtError.message
        : "PIN verification is unavailable.");
    } finally {
      setProfileEditPinBusy(false);
    }
  }

  async function saveProfileChanges() {
    if (!profileEditingUnlocked || profileEditSaving) return;
    setProfileEditSaving(true);
    setProfileEditError("");
    setProfileEditMessage("");
    try {
      await savePersonalProfile(profileDraft);
      setProfileEditingUnlocked(false);
      setProfileEditMessage("Profile details saved.");
    } catch (caughtError) {
      setProfileEditError(caughtError instanceof Error
        ? caughtError.message
        : "Profile details could not be saved.");
    } finally {
      setProfileEditSaving(false);
    }
  }

  function lockProfileEditing() {
    if (profileEditSaving) return;
    setProfileDraft({ displayName: user || "", ...profileFields });
    setProfileEditingUnlocked(false);
    setProfileEditError("");
    setProfileEditMessage("");
  }

  function renderProfileField(field, label, options = {}) {
    const id = field === "displayName"
      ? "profile-display-name"
      : `profile-${field.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;

    return (
      <ProfileField
        {...options}
        id={id}
        label={label}
        onChange={(value) => setProfileDraft((current) => ({ ...current, [field]: value }))}
        readOnly={!profileEditingUnlocked || profileEditSaving}
        value={profileDraft[field]}
      />
    );
  }

  function openAuthenticatorLinkPin(event) {
    authenticatorLinkTriggerRef.current = event.currentTarget;
    setAuthenticatorLinkDeviceName("Linked device");
    setAuthenticatorLinkPin("");
    setAuthenticatorLinkPinError("");
    setAuthenticatorLinkPinOpen(true);
  }

  function closeAuthenticatorLinkPin() {
    if (authenticatorLinkPinBusy) return;
    setAuthenticatorLinkPinOpen(false);
    setAuthenticatorLinkPin("");
    setAuthenticatorLinkPinError("");
    window.requestAnimationFrame(() => authenticatorLinkTriggerRef.current?.focus());
  }

  async function approveAuthenticatorLink(event) {
    event.preventDefault();
    setAuthenticatorLinkPinError("");
    if (!/^\d{4}$/.test(authenticatorLinkPin)) {
      setAuthenticatorLinkPinError("Enter the four-digit card PIN.");
      return;
    }

    setAuthenticatorLinkPinBusy(true);
    try {
      await verifyCardControlPin(authenticatorLinkPin);

      const friendlyName = authenticatorLinkDeviceName.trim().slice(0, 40) || "Linked device";
      setAuthenticatorLinkPinOpen(false);
      setAuthenticatorLinkPin("");
      await startAuthenticatorSetup(friendlyName);
    } catch (caughtError) {
      setAuthenticatorLinkPinError(caughtError instanceof Error
        ? caughtError.message
        : "PIN verification is unavailable.");
    } finally {
      setAuthenticatorLinkPinBusy(false);
      window.requestAnimationFrame(() => authenticatorLinkTriggerRef.current?.focus());
    }
  }

  async function startAuthenticatorSetup(friendlyName = "Google Authenticator") {
    setAuthenticatorError("");
    setAuthenticatorMessage("");
    setAuthenticatorBusy(true);
    try {
      const { data, error } = await getSupabaseClient().auth.mfa.enroll({
        factorType: "totp",
        friendlyName,
        issuer: "Orbit",
      });
      if (error) throw new Error(`Authenticator setup could not start: ${error.message}`);
      if (!data?.id || !data.totp?.secret || !data.totp.qr_code) {
        throw new Error("Supabase returned incomplete authenticator setup details.");
      }

      if (!authenticatorEnabled) setAuthenticatorFactorId(data.id);
      setAuthenticatorSetup({
        factorId: data.id,
        friendlyName,
        qrImageUrl: makeAuthenticatorQrDataUrl(data.totp.qr_code),
        secret: data.totp.secret,
      });
      setAuthenticatorCode("");
      setSecretCopied(false);
    } catch (caughtError) {
      setAuthenticatorError(caughtError instanceof Error
        ? caughtError.message
        : "Authenticator setup could not start.");
    } finally {
      setAuthenticatorBusy(false);
    }
  }

  async function verifyAuthenticatorSetup(event) {
    event.preventDefault();
    setAuthenticatorError("");
    setAuthenticatorMessage("");
    if (!authenticatorSetup || !/^\d{6}$/.test(authenticatorCode)) {
      setAuthenticatorError("Enter the six-digit code from your authenticator app.");
      return;
    }

    setAuthenticatorBusy(true);
    try {
      const supabase = getSupabaseClient();
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
        factorId: authenticatorSetup.factorId,
      });
      if (challengeError) throw new Error(`Authenticator challenge could not be created: ${challengeError.message}`);
      if (!challenge?.id) throw new Error("Supabase returned an incomplete authenticator challenge.");

      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: authenticatorSetup.factorId,
        challengeId: challenge.id,
        code: authenticatorCode,
      });
      if (verifyError) throw new Error(`That authenticator code could not be verified: ${verifyError.message}`);

      const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError) throw new Error(`Authenticator status could not be confirmed: ${assuranceError.message}`);
      if (assurance?.currentLevel !== "aal2") {
        throw new Error("The authenticator was verified, but the secure session could not be upgraded.");
      }

      const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
      if (factorsError) throw new Error(`The new authenticator was verified, but the factor list could not be refreshed: ${factorsError.message}`);
      const verifiedFactors = factors.totp.filter((factor) => factor.status === "verified");
      setAuthenticatorFactors(verifiedFactors);
      setAuthenticatorEnabled(verifiedFactors.length > 0);
      setAuthenticatorFactorId((currentFactorId) => (
        verifiedFactors.find((factor) => factor.id === currentFactorId)?.id
        || verifiedFactors[0]?.id
        || authenticatorSetup.factorId
      ));
      setAuthenticatorStatusLoaded(true);
      setAuthenticatorSetup(null);
      setAuthenticatorCode("");
      setSecretCopied(false);
      setAuthenticatorMessage(`${authenticatorSetup.friendlyName || "Authenticator"} added. You’ll be asked for a current code when you sign in.`);
    } catch (caughtError) {
      setAuthenticatorCode("");
      setAuthenticatorError(caughtError instanceof Error
        ? caughtError.message
        : "Authenticator setup could not be verified.");
    } finally {
      setAuthenticatorBusy(false);
    }
  }

  function openAuthenticatorRemoval(event, factorId = authenticatorFactorId) {
    authenticatorRemoveTriggerRef.current = event.currentTarget;
    setAuthenticatorRemovalFactorId(factorId);
    setAuthenticatorRemovalCode("");
    setAuthenticatorRemovalError("");
    setAuthenticatorRemovalOpen(true);
  }

  function closeAuthenticatorRemoval() {
    setAuthenticatorRemovalOpen(false);
    setAuthenticatorRemovalFactorId("");
    setAuthenticatorRemovalCode("");
    setAuthenticatorRemovalError("");
    window.requestAnimationFrame(() => authenticatorRemoveTriggerRef.current?.focus());
  }

  async function confirmAuthenticatorRemoval(event) {
    event.preventDefault();
    setAuthenticatorRemovalError("");
    if (!/^\d{6}$/.test(authenticatorRemovalCode)) {
      setAuthenticatorRemovalError("Enter your six-digit Service ID access code to continue.");
      return;
    }

    setAuthenticatorRemovalBusy(true);
    try {
      const supabase = getSupabaseClient();
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw new Error(`Your session could not be verified: ${sessionError.message}`);
      if (!sessionData.session?.access_token) throw new Error("Your session has expired. Sign in again.");

      const response = await fetch("/api/auth/service-id/verify", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${sessionData.session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ accessCode: authenticatorRemovalCode }),
      });
      let confirmation;
      try {
        confirmation = await response.json();
      } catch {
        throw new Error("The access-code confirmation service returned an unreadable response.");
      }
      if (!response.ok) {
        throw new Error(typeof confirmation.error === "string"
          ? confirmation.error
          : "The access code could not be confirmed.");
      }
      if (confirmation.verified !== true) {
        throw new Error("The access code was not confirmed. The authenticator was not removed.");
      }

      if (!authenticatorRemovalFactorId) throw new Error("Choose the authenticator to remove, then try again.");
      const { error: unenrollError } = await supabase.auth.mfa.unenroll({ factorId: authenticatorRemovalFactorId });
      if (unenrollError) throw new Error(`The authenticator could not be removed: ${unenrollError.message}`);

      if (authenticatorSetup?.factorId === authenticatorRemovalFactorId) setAuthenticatorSetup(null);
      setAuthenticatorCode("");
      setSecretCopied(false);
      const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
      if (factorsError) {
        setAuthenticatorEnabled(false);
        setAuthenticatorFactorId("");
        setAuthenticatorStatusLoaded(false);
        setAuthenticatorMessage("Authenticator removed. Refresh the page to confirm whether another verified factor remains.");
        closeAuthenticatorRemoval();
        return;
      }

      const remainingFactor = factors.totp.find((factor) => factor.status === "verified");
      const pendingFactor = factors.all.find((factor) => (
        factor.factor_type === "totp" && factor.status === "unverified"
      ));
      setAuthenticatorEnabled(Boolean(remainingFactor));
      setAuthenticatorFactors(factors.totp.filter((factor) => factor.status === "verified"));
      setAuthenticatorFactorId(remainingFactor?.id || pendingFactor?.id || "");
      setAuthenticatorStatusLoaded(true);
      setAuthenticatorMessage(remainingFactor
        ? "This authenticator was removed. Another verified authenticator remains active."
        : "Authenticator removed. Future sign-ins will use your Service ID and access code.");
      closeAuthenticatorRemoval();
    } catch (caughtError) {
      setAuthenticatorRemovalCode("");
      setAuthenticatorRemovalError(caughtError instanceof Error
        ? caughtError.message
        : "The authenticator could not be removed.");
    } finally {
      setAuthenticatorRemovalBusy(false);
    }
  }

  async function copyAuthenticatorSecret() {
    if (!authenticatorSetup) return;
    try {
      await navigator.clipboard.writeText(authenticatorSetup.secret);
      setSecretCopied(true);
    } catch {
      setAuthenticatorError("The key could not be copied. Select it and copy it manually.");
    }
  }

  async function handlePhotoSelection(event) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;

    setPhotoError("");
    setPhotoMessage("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPhotoError("Choose a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > maxProfilePhotoBytes) {
      setPhotoError("Choose an image smaller than 5 MB.");
      return;
    }

    setProcessingPhoto(true);
    try {
      const image = await decodeImageFile(file);
      if (image.naturalWidth * image.naturalHeight > 40_000_000) {
        throw new Error("This image is too large to process. Choose a smaller image.");
      }

      const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not prepare this image. Try another file.");

      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const imageBlob = await encodeProfilePhoto(canvas);
      await uploadProfilePhoto(imageBlob);
      setPhotoMessage("Profile photo uploaded to Supabase.");
    } catch (caughtError) {
      setPhotoError(caughtError instanceof Error ? caughtError.message : "The photo could not be processed.");
    } finally {
      setProcessingPhoto(false);
    }
  }

  async function handleRemoveProfilePhoto() {
    setPhotoError("");
    setPhotoMessage("");
    setProcessingPhoto(true);
    try {
      await removeProfilePhoto();
      setPhotoMessage("Profile photo removed.");
    } catch (caughtError) {
      setPhotoMessage("");
      setPhotoError(caughtError instanceof Error ? caughtError.message : "The profile photo could not be removed.");
    } finally {
      setProcessingPhoto(false);
    }
  }

  return (
    <div className="banking-page profile-page">
      <header className="banking-page-heading">
        <div>
          <p className="banking-eyebrow">Preferences</p>
          <h1>Profile & preferences</h1>
          <p>Manage the personal details available in this experience.</p>
        </div>
      </header>

      <section className="banking-panel profile-identity-panel" aria-label="Profile photo" data-reveal="up">
        <span className="profile-avatar-large">
          <span aria-hidden="true">{profileImage ? <img alt="" src={profileImage} /> : user.slice(0, 1).toUpperCase()}</span>
          <button
            aria-label={profileImage ? "Change profile photo" : "Upload profile photo"}
            aria-describedby="profile-photo-guidance"
            className="profile-avatar-edit"
            disabled={processingPhoto}
            onClick={() => photoInputRef.current?.click()}
            title={profileImage ? "Change profile photo" : "Upload profile photo"}
            type="button"
          >
            <Camera aria-hidden="true" size={14} />
          </button>
        </span>
        <div className="profile-identity-copy">
          <p className="banking-eyebrow">Personal profile</p>
          <h2>{user}</h2>
          <p>Keep your profile recognizable across your Orbit experience.</p>
        </div>
        <div className="profile-photo-actions">
          <input
            accept="image/jpeg,image/png,image/webp"
            aria-label="Choose profile photo"
            hidden
            onChange={handlePhotoSelection}
            ref={photoInputRef}
            type="file"
          />
          <button
            aria-describedby="profile-photo-guidance"
            className="profile-upload-button"
            disabled={processingPhoto}
            onClick={() => photoInputRef.current?.click()}
            type="button"
          >
            <Camera aria-hidden="true" size={16} />
            {processingPhoto ? "Preparing photo…" : profileImage ? "Change photo" : "Upload profile photo"}
          </button>
          {profileImage && (
            <button className="profile-remove-button" disabled={processingPhoto} onClick={handleRemoveProfilePhoto} type="button">
              <Trash2 aria-hidden="true" size={15} />
              Remove
            </button>
          )}
          <small className="profile-photo-guidance" id="profile-photo-guidance">JPG, PNG or WebP · Up to 5 MB</small>
        </div>
        {(photoError || photoMessage) && (
          <p className={photoError ? "profile-photo-message is-error" : "profile-photo-message"} role={photoError ? "alert" : "status"}>
            {photoError || photoMessage}
          </p>
        )}
      </section>

      <div className="profile-page-grid">
        <section className="banking-panel profile-details-panel" data-reveal="left">
          <div className="banking-panel-heading">
            <div><p className="banking-eyebrow">Personal information</p><h2>Your details</h2></div>
          </div>
          <div className="profile-fields">
            <div className="profile-field-section" data-reveal="up">
              <h3>Identity & contact</h3>
              <div className="profile-field-grid">
                {renderProfileField("displayName", "Display name", { autoComplete: "nickname" })}
                {renderProfileField("legalName", "Full legal name", { autoComplete: "name", placeholder: "Not provided" })}
                {renderProfileField("email", "Email address", { autoComplete: "email", placeholder: "name@example.test", type: "email" })}
                {renderProfileField("phone", "Mobile phone", { autoComplete: "tel", placeholder: "(555) 010-0000", type: "tel" })}
                {renderProfileField("dateOfBirth", "Date of birth", { autoComplete: "bday", type: "date" })}
              </div>
            </div>
            <div className="profile-field-section" data-reveal="up" data-reveal-delay="1">
              <h3>Mailing address</h3>
              <div className="profile-field-grid">
                {renderProfileField("address", "Street address", { autoComplete: "address-line1", fullWidth: true, placeholder: "Not provided" })}
                {renderProfileField("addressExtra", "Apartment, suite, or unit (Optional)", { autoComplete: "address-line2", fullWidth: true, placeholder: "Optional" })}
                {renderProfileField("city", "City", { autoComplete: "address-level2", placeholder: "Not provided" })}
                {renderProfileField("region", "State or region", { autoComplete: "address-level1", placeholder: "Not provided" })}
                {renderProfileField("postalCode", "ZIP or postal code", { autoComplete: "postal-code", placeholder: "Not provided" })}
                {renderProfileField("country", "Country", { autoComplete: "country-name" })}
              </div>
            </div>
          </div>
          <div className="profile-edit-controls">
            {profileEditingUnlocked ? (
              <>
                <p className="profile-edit-hint">Editing is unlocked. Locking now discards unsaved changes.</p>
                <div className="profile-edit-actions">
                  <button
                    className="banking-submit-button"
                    disabled={profileEditSaving}
                    onClick={() => void saveProfileChanges()}
                    type="button"
                  >
                    {profileEditSaving ? "Saving…" : "Save changes"}
                  </button>
                  <button
                    className="profile-edit-lock"
                    disabled={profileEditSaving}
                    onClick={lockProfileEditing}
                    type="button"
                  >
                    Lock editing
                  </button>
                </div>
              </>
            ) : (
              <>
                <button
                  aria-haspopup="dialog"
                  className="banking-submit-button profile-edit-unlock"
                  onClick={openProfileEditPin}
                  ref={profileEditPinTriggerRef}
                  type="button"
                >
                  Unlock editing
                </button>
                <p className="profile-edit-hint">Enter your four-digit card PIN to enable profile changes.</p>
              </>
            )}
            {profileEditError && <p className="profile-form-error" role="alert">{profileEditError}</p>}
            {profileEditMessage && <p className="profile-form-success" role="status">{profileEditMessage}</p>}
          </div>
        </section>

        <aside className="profile-side-column">
          <section className="banking-panel profile-authenticator-panel" data-reveal="right">
            <div className="banking-panel-heading">
              <div><p className="banking-eyebrow">Sign-in security</p><h2>Authenticator app</h2></div>
              <span className="profile-authenticator-icon"><ShieldCheck aria-hidden="true" size={18} /></span>
            </div>
            {authenticatorLoading ? (
              <p className="profile-authenticator-copy" role="status">Checking authenticator status…</p>
            ) : !authenticatorStatusLoaded ? (
              <p className="profile-authenticator-copy">Authenticator status is unavailable. Refresh the page before changing setup.</p>
            ) : authenticatorSetup ? (
              <div className="profile-authenticator-setup">
                <p className="profile-authenticator-copy">
                  Scan this QR code on {authenticatorSetup.friendlyName || "your other device"}, or enter the setup key manually. The current authenticator remains active until you remove it.
                </p>
                <img
                  alt={`${authenticatorSetup.friendlyName || "Linked device"} authenticator setup QR code`}
                  className="profile-authenticator-qr"
                  src={authenticatorSetup.qrImageUrl}
                />
                <div className="profile-authenticator-secret">
                  <span>Manual setup key</span>
                  <code>{authenticatorSetup.secret}</code>
                  <button
                    aria-label={secretCopied ? "Setup key copied" : "Copy setup key"}
                    className="profile-authenticator-copy-button"
                    disabled={secretCopied}
                    onClick={copyAuthenticatorSecret}
                    type="button"
                  >
                    {secretCopied ? <Check aria-hidden="true" size={14} /> : <Copy aria-hidden="true" size={14} />}
                    {secretCopied ? "Copied" : "Copy key"}
                  </button>
                </div>
                <form className="profile-authenticator-form" onSubmit={verifyAuthenticatorSetup}>
                  <label htmlFor="profile-authenticator-code-1">Enter the six-digit code from that device to finish linking</label>
                  <OneTimeCodeInput
                    id="profile-authenticator-code"
                    label="Authenticator setup code"
                    onChange={setAuthenticatorCode}
                    value={authenticatorCode}
                  />
                  <button className="banking-submit-button" disabled={authenticatorBusy} type="submit">
                    {authenticatorBusy ? "Verifying…" : "Verify and link device"}
                  </button>
                </form>
                <button
                  className="profile-authenticator-cancel"
                  disabled={authenticatorBusy}
                  onClick={(event) => openAuthenticatorRemoval(event, authenticatorSetup.factorId)}
                  type="button"
                >
                  Cancel setup
                </button>
              </div>
            ) : authenticatorEnabled ? (
              <div className="profile-authenticator-enabled">
                <span><Check aria-hidden="true" size={15} /> Enabled</span>
                <p>Use a current code from a registered authenticator after entering your Service ID and access code.</p>
                <p>Each linked device has a separate authenticator entry. Choose the matching device at sign-in.</p>
                <div className="profile-authenticator-factor-list">
                  {authenticatorFactors.map((factor, index) => (
                    <div className="profile-authenticator-factor" key={factor.id}>
                      <span>{factor.friendly_name || `Authenticator ${index + 1}`}</span>
                      <button
                        className="profile-authenticator-remove-button"
                        disabled={authenticatorBusy || authenticatorRemovalBusy}
                        onClick={(event) => openAuthenticatorRemoval(event, factor.id)}
                        type="button"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  className="banking-submit-button"
                  disabled={authenticatorBusy || authenticatorRemovalBusy}
                  onClick={openAuthenticatorLinkPin}
                  ref={authenticatorLinkTriggerRef}
                  type="button"
                >
                  {authenticatorBusy ? "Preparing…" : "Link another device"}
                </button>
              </div>
            ) : authenticatorFactorId ? (
              <div className="profile-authenticator-enabled">
                <p>There is an unfinished authenticator setup on this account.</p>
                <button
                  className="profile-authenticator-cancel"
                  disabled={authenticatorBusy}
                  onClick={openAuthenticatorRemoval}
                  type="button"
                >
                  Remove unfinished setup
                </button>
              </div>
            ) : (
              <div className="profile-authenticator-setup">
                <p className="profile-authenticator-copy">Add an authenticator app for a second sign-in step. Google Authenticator and other TOTP apps are supported.</p>
                <button
                  className="banking-submit-button"
                  disabled={authenticatorBusy}
                  onClick={startAuthenticatorSetup}
                  type="button"
                >
                  {authenticatorBusy ? "Preparing setup…" : "Set up authenticator"}
                </button>
              </div>
            )}
            {authenticatorError && <p className="profile-form-error" role="alert">{authenticatorError}</p>}
            {authenticatorMessage && <p className="profile-form-success" role="status">{authenticatorMessage}</p>}
            {!authenticatorLoading && (
              <p className="profile-note">Keep your setup key private. Orbit will never ask you to share it.</p>
            )}
          </section>

          <section aria-labelledby="profile-sessions-title" className="banking-panel profile-sessions-panel" data-reveal="right">
            <div className="banking-panel-heading">
              <div><p className="banking-eyebrow">Account security</p><h2 id="profile-sessions-title">Signed-in devices</h2></div>
              <button
                aria-label="Refresh signed-in devices"
                className="profile-sessions-refresh"
                disabled={authSessionsLoading || Boolean(revokingSessionId) || signingOutAll}
                ref={sessionPinFallbackRef}
                onClick={() => {
                  setAuthSessionsMessage("");
                  void refreshAuthSessions();
                }}
                type="button"
              >
                Refresh
              </button>
            </div>
            <p className="profile-sessions-description">
              Review browsers, devices, sign-in IPs, and approximate Vercel locations. Location can be inaccurate with VPNs or mobile networks. Older sessions may not have network details until you sign in again. Removing a device signs it out within a few seconds while online; offline devices sign out when they reconnect.
            </p>
            {authSessionsError && <p className="profile-form-error" role="alert">{authSessionsError}</p>}
            {authSessionsMetadataWarning && <p className="profile-form-error" role="status">{authSessionsMetadataWarning}</p>}
            {authSessionsMessage && <p className="profile-form-success" role="status">{authSessionsMessage}</p>}
            {authSessionsLoading ? (
              <p className="profile-sessions-empty" role="status">Loading signed-in devices…</p>
            ) : authSessions.length > 0 ? (
              <ul className="profile-sessions-list">
                {authSessions.map((session) => {
                  const currentDeviceHint = session.isCurrent && typeof navigator !== "undefined"
                    ? `${navigator.userAgentData?.platform || ""} ${navigator.platform || ""} ${navigator.userAgentData?.mobile ? "Mobile" : ""}`
                    : "";
                  const deviceInfo = getSessionDeviceInfo(
                    session.isCurrent && typeof navigator !== "undefined"
                      ? `${navigator.userAgent} ${session.userAgent || ""} ${currentDeviceHint}`
                      : session.userAgent,
                  );
                  const location = [
                    session.locationCity,
                    session.locationRegion,
                    session.locationCountry,
                  ].filter(Boolean).join(", ") || "Unavailable";
                  const isBusy = revokingSessionId === session.sessionId;
                  return (
                    <li className="profile-session-item" key={session.sessionId}>
                      <div className="profile-session-copy">
                        <div className="profile-session-title">
                          <b>{deviceInfo.browserName}</b>
                          {session.isCurrent && <span className="profile-session-current">This device</span>}
                        </div>
                        <small>{deviceInfo.deviceName}</small>
                        <small>{deviceInfo.operatingSystem} · {deviceInfo.deviceType}</small>
                        <small>Sign-in location {location}</small>
                        <small>Sign-in IP {session.ipAddress || "Unavailable"}</small>
                        <small>Last active {formatSessionTime(session.lastActiveAt)}</small>
                        <small>Signed in {formatSessionTime(session.createdAt)}</small>
                      </div>
                      <button
                        aria-label={`${session.isCurrent ? "Sign out" : "Remove"} ${deviceInfo.browserName} on ${deviceInfo.deviceName}`}
                        className={session.isCurrent ? "profile-session-remove is-current" : "profile-session-remove"}
                        disabled={Boolean(revokingSessionId) || signingOutAll}
                        onClick={(event) => {
                          setAuthSessionsError("");
                          sessionConfirmationTriggerRef.current = event.currentTarget;
                          setSessionToConfirm(session);
                          setSignOutAllConfirmOpen(false);
                        }}
                        type="button"
                      >
                        {isBusy ? session.isCurrent ? "Signing out…" : "Removing…" : session.isCurrent ? "Sign out" : "Remove"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : !authSessionsError ? (
              <p className="profile-sessions-empty">No signed-in devices were returned.</p>
            ) : null}
            {signOutAllConfirmOpen ? (
              <div aria-labelledby="profile-sign-out-all-title" className="profile-sessions-confirm" role="group">
                <b id="profile-sign-out-all-title">Are you sure you want to sign out everywhere?</b>
                <p>This ends every Orbit session and returns this device to sign in. Other online devices will be signed out within a few seconds; offline devices sign out when they reconnect.</p>
                <div>
                  <button
                    disabled={signingOutAll}
                    onClick={() => setSignOutAllConfirmOpen(false)}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    disabled={signingOutAll}
                    onClick={() => requestSessionPin({ type: "all" })}
                    type="button"
                  >
                    Continue to PIN
                  </button>
                </div>
              </div>
            ) : (
              <button
                className="profile-sessions-signout-all"
                disabled={signingOutAll}
                onClick={() => {
                  setSessionToConfirm(null);
                  setSignOutAllConfirmOpen(true);
                }}
                type="button"
              >
                Sign out all devices
              </button>
            )}
          </section>

          <section className="banking-panel profile-preferences-panel" data-reveal="right">
            <div className="banking-panel-heading"><div><p className="banking-eyebrow">Preferences</p><h2>Privacy &amp; session</h2></div></div>
            <div className="profile-preference-row">
              <span className="profile-preference-icon"><AppIcon name={balancesVisible ? "eye" : "eyeOff"} size={18} /></span>
              <span><b>Show balances</b><small>Hide account and activity amounts from view</small></span>
              <button aria-pressed={!balancesVisible} className={balancesVisible ? "card-toggle" : "card-toggle active"} onClick={() => setBalancesVisible((visible) => !visible)} type="button">
                <span />
                <span className="visually-hidden">{balancesVisible ? "Hide balances" : "Show balances"}</span>
              </button>
            </div>
            <Link className="profile-help-link" href="/dashboard/help"><AppIcon name="help" size={16} />Help &amp; concept information</Link>
          </section>

          <section className="banking-panel profile-service-panel" data-reveal="right" data-reveal-delay="1">
            <div className="banking-panel-heading">
              <div><p className="banking-eyebrow">Illustrative details</p><h2>Service profile</h2></div>
            </div>
            <div className="profile-service-summary">
              <dl>
                <div><dt>Branch</dt><dd>U.S. Marine Corps</dd></div>
              </dl>
            </div>
          </section>

        </aside>
      </div>
      <button
        aria-haspopup="dialog"
        className="profile-mobile-signout"
        onClick={(event) => requestSignOut(event.currentTarget)}
        type="button"
      >
        <AppIcon name="logout" size={16} />
        Sign out
      </button>
      {sessionToConfirm && typeof document !== "undefined" && createPortal(
        <div
          className="profile-session-confirm-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !revokingSessionIdRef.current) {
              setSessionToConfirm(null);
            }
          }}
        >
          <section
            aria-describedby="profile-session-confirm-description"
            aria-labelledby="profile-session-confirm-title"
            aria-modal="true"
            className="profile-session-confirm-dialog"
            ref={sessionConfirmationDialogRef}
            role="dialog"
            tabIndex={-1}
          >
            <p className="banking-eyebrow">Device security</p>
            <h2 id="profile-session-confirm-title">
              {sessionToConfirm.isCurrent ? "Are you sure you want to sign out?" : "Are you sure you want to remove this device?"}
            </h2>
            <p className="profile-session-confirm-copy" id="profile-session-confirm-description">
              {sessionToConfirm.isCurrent
                ? "This will sign out this device. Your other devices will stay signed in."
                : "This removes the device session. It will be signed out within a few seconds while online, or when it reconnects."}
            </p>
            <div className="profile-session-confirm-actions">
              <button
                className="profile-session-confirm-cancel"
                disabled={Boolean(revokingSessionId)}
                onClick={() => setSessionToConfirm(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="profile-session-confirm-submit"
                disabled={Boolean(revokingSessionId)}
                onClick={() => requestSessionPin({ type: "device", session: sessionToConfirm })}
                type="button"
              >
                Continue to PIN
              </button>
            </div>
          </section>
        </div>,
        document.body,
      )}
      {sessionPinAction && typeof document !== "undefined" && createPortal(
        <div
          className="profile-authenticator-remove-backdrop profile-session-pin-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !sessionPinBusy) closeSessionPin();
          }}
        >
          <section
            aria-describedby="session-pin-description"
            aria-labelledby="session-pin-title"
            aria-modal="true"
            className="profile-authenticator-remove-dialog"
            ref={sessionPinDialogRef}
            role="dialog"
            tabIndex={-1}
          >
            <span className="profile-authenticator-icon"><ShieldCheck aria-hidden="true" size={18} /></span>
            <p className="banking-eyebrow">Device security</p>
            <h2 id="session-pin-title">Confirm with card PIN</h2>
            <p className="profile-authenticator-remove-copy" id="session-pin-description">
              Enter your four-digit card PIN to {sessionPinAction.type === "all"
                ? "sign out all devices"
                : sessionPinAction.session.isCurrent
                  ? "sign out this device"
                  : "remove this device"}.
            </p>
            <form className="profile-authenticator-removal-form" onSubmit={confirmSessionPin}>
              <label htmlFor="session-card-pin-1">Four-digit card PIN</label>
              <OneTimeCodeInput
                autoComplete="off"
                disabled={sessionPinBusy}
                id="session-card-pin"
                label="Card PIN"
                length={4}
                masked
                onChange={(value) => {
                  setSessionPin(value);
                  setSessionPinError("");
                }}
                value={sessionPin}
              />
              {sessionPinError && (
                <p className="profile-form-error" role="alert">{sessionPinError}</p>
              )}
              <div className="profile-authenticator-removal-actions">
                <button
                  className="profile-authenticator-removal-cancel"
                  disabled={sessionPinBusy}
                  onClick={closeSessionPin}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="profile-authenticator-removal-confirm"
                  disabled={sessionPinBusy || sessionPin.length !== 4}
                  type="submit"
                >
                  {sessionPinBusy
                    ? "Verifying…"
                    : sessionPinAction.type === "all"
                      ? "Verify PIN & sign out"
                      : "Verify PIN & continue"}
                </button>
              </div>
            </form>
          </section>
        </div>,
        document.body,
      )}
      {profileEditPinOpen && typeof document !== "undefined" && createPortal(
        <div
          className="profile-authenticator-remove-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !profileEditPinBusy) closeProfileEditPin();
          }}
        >
          <section
            aria-describedby="profile-edit-pin-description"
            aria-labelledby="profile-edit-pin-title"
            aria-modal="true"
            className="profile-authenticator-remove-dialog"
            ref={profileEditPinDialogRef}
            role="dialog"
            tabIndex={-1}
          >
            <button
              aria-label="Close profile editing PIN dialog"
              className="profile-authenticator-remove-close"
              disabled={profileEditPinBusy}
              onClick={closeProfileEditPin}
              type="button"
            >
              <X aria-hidden="true" size={17} />
            </button>
            <span className="profile-authenticator-icon"><ShieldCheck aria-hidden="true" size={18} /></span>
            <p className="banking-eyebrow">Profile security</p>
            <h2 id="profile-edit-pin-title">Unlock profile editing</h2>
            <p className="profile-authenticator-remove-copy" id="profile-edit-pin-description">
              Enter your four-digit card PIN to unlock your profile fields.
            </p>
            <form className="profile-authenticator-removal-form" onSubmit={unlockProfileEditing}>
              <label htmlFor="profile-edit-pin-1">Four-digit card PIN</label>
              <OneTimeCodeInput
                autoComplete="off"
                disabled={profileEditPinBusy}
                id="profile-edit-pin"
                label="Card PIN"
                length={4}
                masked
                onChange={(value) => {
                  setProfileEditPin(value);
                  setProfileEditPinError("");
                }}
                value={profileEditPin}
              />
              {profileEditPinError && (
                <p className="profile-form-error" role="alert">{profileEditPinError}</p>
              )}
              <div className="profile-authenticator-removal-actions">
                <button
                  className="profile-authenticator-removal-cancel"
                  disabled={profileEditPinBusy}
                  onClick={closeProfileEditPin}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="profile-authenticator-removal-confirm"
                  disabled={profileEditPinBusy || profileEditPin.length !== 4}
                  type="submit"
                >
                  {profileEditPinBusy ? "Verifying…" : "Verify PIN & unlock"}
                </button>
              </div>
            </form>
          </section>
        </div>,
        document.body,
      )}
      {authenticatorLinkPinOpen && typeof document !== "undefined" && createPortal(
        <div
          className="profile-authenticator-remove-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !authenticatorLinkPinBusy) closeAuthenticatorLinkPin();
          }}
        >
          <section
            aria-describedby="authenticator-link-description"
            aria-labelledby="authenticator-link-title"
            aria-modal="true"
            className="profile-authenticator-remove-dialog"
            ref={authenticatorLinkDialogRef}
            role="dialog"
            tabIndex={-1}
          >
            <button
              aria-label="Close link authenticator dialog"
              className="profile-authenticator-remove-close"
              disabled={authenticatorLinkPinBusy}
              onClick={closeAuthenticatorLinkPin}
              type="button"
            >
              <X aria-hidden="true" size={17} />
            </button>
            <span className="profile-authenticator-icon"><ShieldCheck aria-hidden="true" size={18} /></span>
            <p className="banking-eyebrow">Approve new authenticator</p>
            <h2 id="authenticator-link-title">Link another device</h2>
            <p className="profile-authenticator-remove-copy" id="authenticator-link-description">
              Verify your card PIN to reveal a one-time setup QR code and key for a new authenticator entry. Your existing authenticator stays active.
            </p>
            <form className="profile-authenticator-removal-form" onSubmit={approveAuthenticatorLink}>
              <label htmlFor="authenticator-link-device-name">Device name</label>
              <input
                autoComplete="off"
                id="authenticator-link-device-name"
                maxLength={40}
                onChange={(event) => setAuthenticatorLinkDeviceName(event.target.value)}
                placeholder="e.g. Personal phone"
                value={authenticatorLinkDeviceName}
              />
              <label htmlFor="authenticator-link-pin-1">Four-digit card PIN</label>
              <OneTimeCodeInput
                autoComplete="off"
                disabled={authenticatorLinkPinBusy}
                id="authenticator-link-pin"
                label="Card PIN"
                length={4}
                masked
                onChange={(value) => {
                  setAuthenticatorLinkPin(value);
                  setAuthenticatorLinkPinError("");
                }}
                value={authenticatorLinkPin}
              />
              {authenticatorLinkPinError && (
                <p className="profile-form-error" role="alert">{authenticatorLinkPinError}</p>
              )}
              <div className="profile-authenticator-removal-actions">
                <button
                  className="profile-authenticator-removal-cancel"
                  disabled={authenticatorLinkPinBusy}
                  onClick={closeAuthenticatorLinkPin}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="profile-authenticator-removal-confirm"
                  disabled={authenticatorLinkPinBusy || authenticatorLinkPin.length !== 4}
                  type="submit"
                >
                  {authenticatorLinkPinBusy ? "Verifying…" : "Verify PIN"}
                </button>
              </div>
            </form>
          </section>
        </div>,
        document.body,
      )}
      {authenticatorRemovalOpen && typeof document !== "undefined" && createPortal(
        <div
          className="profile-authenticator-remove-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !authenticatorRemovalBusy) closeAuthenticatorRemoval();
          }}
        >
          <section
            aria-describedby="authenticator-removal-description"
            aria-labelledby="authenticator-removal-title"
            aria-modal="true"
            className="profile-authenticator-remove-dialog"
            ref={authenticatorRemoveDialogRef}
            role="dialog"
            tabIndex={-1}
          >
            <button
              aria-label="Close authenticator removal dialog"
              className="profile-authenticator-remove-close"
              disabled={authenticatorRemovalBusy}
              onClick={closeAuthenticatorRemoval}
              type="button"
            >
              <X aria-hidden="true" size={17} />
            </button>
            <span className="profile-authenticator-icon"><ShieldCheck aria-hidden="true" size={18} /></span>
            <p className="banking-eyebrow">Confirm security change</p>
            <h2 id="authenticator-removal-title">
              {authenticatorSetup?.factorId === authenticatorRemovalFactorId
                ? "Remove unfinished setup?"
                : authenticatorEnabled ? "Remove authenticator?" : "Remove unfinished setup?"}
            </h2>
            <p className="profile-authenticator-remove-copy" id="authenticator-removal-description">
              Enter your six-digit Service ID access code to confirm. This removes only the selected authenticator factor; your Orbit account and profile will remain.
            </p>
            <form className="profile-authenticator-removal-form" onSubmit={confirmAuthenticatorRemoval}>
              <label htmlFor="authenticator-removal-code-1">Service ID access code</label>
              <OneTimeCodeInput
                autoComplete="new-password"
                id="authenticator-removal-code"
                label="Service ID access code"
                masked
                onChange={setAuthenticatorRemovalCode}
                value={authenticatorRemovalCode}
              />
              {authenticatorRemovalError && (
                <p className="profile-form-error" role="alert">{authenticatorRemovalError}</p>
              )}
              <div className="profile-authenticator-removal-actions">
                <button
                  className="profile-authenticator-removal-cancel"
                  disabled={authenticatorRemovalBusy}
                  onClick={closeAuthenticatorRemoval}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="profile-authenticator-removal-confirm"
                  disabled={authenticatorRemovalBusy || authenticatorRemovalCode.length !== 6}
                  type="submit"
                >
                  {authenticatorRemovalBusy ? "Confirming…" : "Verify & remove"}
                </button>
              </div>
            </form>
          </section>
        </div>,
        document.body,
      )}
      <ScrollReveal />
    </div>
  );
}
