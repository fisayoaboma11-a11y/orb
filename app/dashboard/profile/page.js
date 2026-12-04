"use client";

import Link from "next/link";
import { Camera, Pencil, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { AppIcon } from "../dashboard-components";
import { useDashboard } from "../dashboard-context";
import AccountVerificationModal from "../account-verification-modal";
import ScrollReveal from "../../scroll-reveal";

const maxProfilePhotoBytes = 5 * 1024 * 1024;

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
                <label htmlFor="profile-country"><span>Country <small>Non-editable</small></span><input autoComplete="country-name" id="profile-country" readOnly value={profileFields.country} /></label>
              </div>
            </div>
          </div>
        </section>

        <aside className="profile-side-column">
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
