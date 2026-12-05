"use client";

import Link from "next/link";
import { Camera, Check, Copy, Pencil, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppIcon } from "../dashboard-components";
import { useDashboard } from "../dashboard-context";
import AccountVerificationModal from "../account-verification-modal";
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
  onRequestEdit,
  placeholder,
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
          placeholder={placeholder}
          readOnly
          type={type}
          value={value}
        />
        <button
          aria-haspopup="dialog"
          aria-label={`Verify identity before editing ${label}`}
          className="profile-field-icon-button"
          onClick={(event) => onRequestEdit(event.currentTarget)}
          type="button"
        >
          <Pencil aria-hidden="true" size={14} />
        </button>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const {
    user,
    profileImage,
    personalProfile,
    uploadProfilePhoto,
    removeProfilePhoto,
    balancesVisible,
    setBalancesVisible,
    requestSignOut,
  } = useDashboard();
  const photoInputRef = useRef(null);
  const verificationTriggerRef = useRef(null);
  const [verificationModalOpen, setVerificationModalOpen] = useState(false);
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
  const [photoError, setPhotoError] = useState("");
  const [photoMessage, setPhotoMessage] = useState("");
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [authenticatorEnabled, setAuthenticatorEnabled] = useState(false);
  const [authenticatorLoading, setAuthenticatorLoading] = useState(true);
  const [authenticatorStatusLoaded, setAuthenticatorStatusLoaded] = useState(false);
  const [authenticatorBusy, setAuthenticatorBusy] = useState(false);
  const [authenticatorFactorId, setAuthenticatorFactorId] = useState("");
  const [authenticatorSetup, setAuthenticatorSetup] = useState(null);
  const [authenticatorCode, setAuthenticatorCode] = useState("");
  const [authenticatorError, setAuthenticatorError] = useState("");
  const [authenticatorMessage, setAuthenticatorMessage] = useState("");
  const [secretCopied, setSecretCopied] = useState(false);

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

  function showSecurityRequirements(trigger) {
    verificationTriggerRef.current = trigger;
    setVerificationModalOpen(true);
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
        onRequestEdit={showSecurityRequirements}
        value={field === "displayName" ? user : profileFields[field]}
      />
    );
  }

  async function startAuthenticatorSetup() {
    setAuthenticatorError("");
    setAuthenticatorMessage("");
    setAuthenticatorBusy(true);
    try {
      const { data, error } = await getSupabaseClient().auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "Google Authenticator",
        issuer: "Orbit",
      });
      if (error) throw new Error(`Authenticator setup could not start: ${error.message}`);
      if (!data?.id || !data.totp?.secret || !data.totp.qr_code) {
        throw new Error("Supabase returned incomplete authenticator setup details.");
      }

      setAuthenticatorFactorId(data.id);
      setAuthenticatorSetup({
        factorId: data.id,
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

      setAuthenticatorEnabled(true);
      setAuthenticatorFactorId(authenticatorSetup.factorId);
      setAuthenticatorSetup(null);
      setAuthenticatorCode("");
      setSecretCopied(false);
      setAuthenticatorMessage("Google Authenticator is set up. You’ll be asked for a current code when you sign in.");
    } catch (caughtError) {
      setAuthenticatorCode("");
      setAuthenticatorError(caughtError instanceof Error
        ? caughtError.message
        : "Authenticator setup could not be verified.");
    } finally {
      setAuthenticatorBusy(false);
    }
  }

  async function cancelAuthenticatorSetup() {
    if (!authenticatorFactorId || authenticatorEnabled) return;

    setAuthenticatorError("");
    setAuthenticatorMessage("");
    setAuthenticatorBusy(true);
    try {
      const { error } = await getSupabaseClient().auth.mfa.unenroll({ factorId: authenticatorFactorId });
      if (error) throw new Error(`Incomplete authenticator setup could not be removed: ${error.message}`);
      setAuthenticatorFactorId("");
      setAuthenticatorSetup(null);
      setAuthenticatorCode("");
      setSecretCopied(false);
      setAuthenticatorMessage("Incomplete authenticator setup was removed.");
    } catch (caughtError) {
      setAuthenticatorError(caughtError instanceof Error
        ? caughtError.message
        : "Incomplete authenticator setup could not be removed.");
    } finally {
      setAuthenticatorBusy(false);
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
            ) : authenticatorEnabled ? (
              <div className="profile-authenticator-enabled">
                <span><Check aria-hidden="true" size={15} /> Enabled</span>
                <p>Use a current code from your authenticator app after entering your Service ID and access code.</p>
              </div>
            ) : authenticatorSetup ? (
              <div className="profile-authenticator-setup">
                <p className="profile-authenticator-copy">Scan this code in Google Authenticator, or enter the setup key manually.</p>
                <img
                  alt="Authenticator app setup QR code"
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
                  <label htmlFor="profile-authenticator-code-1">Enter the six-digit code to finish setup</label>
                  <OneTimeCodeInput
                    id="profile-authenticator-code"
                    label="Authenticator setup code"
                    onChange={setAuthenticatorCode}
                    value={authenticatorCode}
                  />
                  <button className="banking-submit-button" disabled={authenticatorBusy} type="submit">
                    {authenticatorBusy ? "Verifying…" : "Verify authenticator"}
                  </button>
                </form>
                <button
                  className="profile-authenticator-cancel"
                  disabled={authenticatorBusy}
                  onClick={cancelAuthenticatorSetup}
                  type="button"
                >
                  Cancel setup
                </button>
              </div>
            ) : authenticatorFactorId ? (
              <div className="profile-authenticator-enabled">
                <p>There is an unfinished authenticator setup on this account.</p>
                <button
                  className="profile-authenticator-cancel"
                  disabled={authenticatorBusy}
                  onClick={cancelAuthenticatorSetup}
                  type="button"
                >
                  {authenticatorBusy ? "Removing…" : "Remove unfinished setup"}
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
      {verificationModalOpen && (
        <AccountVerificationModal
          onClose={() => setVerificationModalOpen(false)}
          triggerRef={verificationTriggerRef}
        />
      )}
      <ScrollReveal />
    </div>
  );
}
