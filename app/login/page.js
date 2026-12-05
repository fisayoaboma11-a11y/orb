"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseClient } from "../../lib/supabase-client";
import OneTimeCodeInput from "../one-time-code-input";

export default function LoginPage() {
  const router = useRouter();
  const [serviceId, setServiceId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [sessionNotice, setSessionNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authenticatorStep, setAuthenticatorStep] = useState(false);
  const [authenticatorFactorId, setAuthenticatorFactorId] = useState("");
  const [authenticatorFactors, setAuthenticatorFactors] = useState([]);
  const [authenticatorCode, setAuthenticatorCode] = useState("");
  const [requestAccessOpen, setRequestAccessOpen] = useState(false);
  const requestAccessModalRef = useRef(null);
  const requestAccessTriggerRef = useRef(null);
  const requestAccessCloseRef = useRef(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("session") === "revoked") {
      setSessionNotice("This device was signed out because its session was removed.");
    }

    let active = true;
    let supabase;
    try {
      supabase = getSupabaseClient();
    } catch (sessionError) {
      setError(sessionError instanceof Error ? sessionError.message : "Supabase authentication is not configured.");
      return undefined;
    }

    async function restoreSession() {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (!active) return;
        if (sessionError) throw sessionError;
        if (!data.session) return;

        const requiresAuthenticator = await prepareAuthenticatorStep(() => active);
        if (active && !requiresAuthenticator) router.replace("/dashboard");
      } catch (sessionError) {
        if (active) {
          setError(sessionError instanceof Error
            ? `Could not restore your saved session: ${sessionError.message}`
            : "Could not restore your saved session. Sign in again to continue.");
        }
      }
    }

    void restoreSession();

    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!requestAccessOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    requestAccessCloseRef.current?.focus();

    function handleRequestAccessKeyDown(event) {
      if (event.key === "Escape") {
        closeRequestAccess();
      }
      if (event.key === "Tab") {
        const focusable = requestAccessModalRef.current?.querySelectorAll("button:not(:disabled)");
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

    document.addEventListener("keydown", handleRequestAccessKeyDown);
    return () => {
      document.removeEventListener("keydown", handleRequestAccessKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [requestAccessOpen]);

  function closeRequestAccess() {
    setRequestAccessOpen(false);
    requestAccessTriggerRef.current?.focus();
  }

  async function prepareAuthenticatorStep(isCurrent = () => true) {
    const client = getSupabaseClient();
    const { data: assurance, error: assuranceError } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assuranceError) throw new Error(`Authenticator status could not be checked: ${assuranceError.message}`);
    if (assurance?.currentLevel === "aal2" || assurance?.nextLevel !== "aal2") return false;

    const { data: factors, error: factorsError } = await client.auth.mfa.listFactors();
    if (factorsError) throw new Error(`Authenticator factor could not be loaded: ${factorsError.message}`);
    const verifiedFactors = factors.totp.filter((candidate) => candidate.status === "verified");
    if (verifiedFactors.length === 0) {
      throw new Error("This account requires an authenticator app, but no verified authenticator was found. Contact support.");
    }
    if (!isCurrent()) return null;

    setAuthenticatorFactors(verifiedFactors);
    setAuthenticatorFactorId(verifiedFactors[0].id);
    setAuthenticatorCode("");
    setAuthenticatorStep(true);
    return true;
  }

  async function signIn(event) {
    event.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(password)) {
      setError("Enter your six-digit access code.");
      return;
    }
    setIsSubmitting(true);

    try {
      let deviceModel = "";
      if (navigator.userAgentData?.getHighEntropyValues) {
        try {
          const hints = await navigator.userAgentData.getHighEntropyValues(["model"]);
          deviceModel = typeof hints.model === "string" ? hints.model : "";
        } catch {
          deviceModel = "";
        }
      }

      const response = await fetch("/api/auth/service-id", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceId, accessCode: password, deviceModel }),
      });
      let result;
      try {
        result = await response.json();
      } catch {
        setError("The sign-in service returned an unreadable response. Try again shortly.");
        return;
      }

      if (!response.ok) {
        setError(typeof result.error === "string" ? result.error : "Unable to sign in. Try again.");
        return;
      }
      if (typeof result.access_token !== "string" || typeof result.refresh_token !== "string") {
        setError("The sign-in service returned incomplete credentials. Try again shortly.");
        return;
      }

      const { error: sessionError } = await getSupabaseClient().auth.setSession({
        access_token: result.access_token,
        refresh_token: result.refresh_token,
      });
      if (sessionError) {
        setError("Your secure session could not be established. Try again.");
        return;
      }

      setPassword("");
      const requiresAuthenticator = await prepareAuthenticatorStep();
      if (!requiresAuthenticator) router.replace("/dashboard");
    } catch (caughtError) {
      setError(caughtError instanceof Error
        ? `Sign-in could not be completed: ${caughtError.message}`
        : "The sign-in service is unavailable. Check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function verifyAuthenticator(event) {
    event.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(authenticatorCode)) {
      setError("Enter the six-digit code from your authenticator app.");
      return;
    }

    setIsSubmitting(true);
    try {
      const client = getSupabaseClient();
      const { error: verifyError } = await client.auth.mfa.challengeAndVerify({
        factorId: authenticatorFactorId,
        code: authenticatorCode,
      });
      if (verifyError) throw new Error(`Authenticator verification failed: ${verifyError.message}`);

      const { data: assurance, error: assuranceError } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError) throw new Error(`Authenticator status could not be confirmed: ${assuranceError.message}`);
      if (assurance?.currentLevel !== "aal2") {
        throw new Error("The authenticator code was accepted, but the secure session could not be upgraded.");
      }

      router.replace("/dashboard");
    } catch (caughtError) {
      setAuthenticatorCode("");
      setError(caughtError instanceof Error
        ? caughtError.message
        : "Authenticator verification failed. Check the code and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function useDifferentCredentials() {
    setIsSubmitting(true);
    setError("");
    try {
      const { error: signOutError } = await getSupabaseClient().auth.signOut({ scope: "local" });
      if (signOutError) throw new Error(`The current session could not be cleared: ${signOutError.message}`);
      setAuthenticatorStep(false);
      setAuthenticatorFactorId("");
      setAuthenticatorFactors([]);
      setAuthenticatorCode("");
      setServiceId("");
      setPassword("");
    } catch (caughtError) {
      setError(caughtError instanceof Error
        ? caughtError.message
        : "The current session could not be cleared.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <header className="auth-header">
        <a className="brand auth-brand" href="/" aria-label="Orbit home">
          <span className="brand-mini-mark" aria-hidden="true" />
          <span>orbit</span>
        </a>
        <span className="demo-label"><i /> Secure operations environment</span>
      </header>

      <main className="auth-layout">
        <section className="auth-story">
          <p className="auth-kicker">Welcome aboard, Commander.</p>
          <h1>Your money,<br /><span>in good orbit.</span></h1>
          <p className="auth-story-copy">Manage your military finances from one place. Sign in to review accounts, spending, and savings in your Orbit dashboard.</p>
        </section>

        <section className="auth-card" aria-labelledby="login-title">
          <p className="auth-kicker">Verified military personnel</p>
          <h2 id="login-title">{authenticatorStep ? "Verify your identity" : "Access Orbit"}</h2>
          <p className="auth-intro">
            {authenticatorStep
              ? "Enter the current six-digit code from your authenticator app."
              : "Enter your issued credentials to establish command access."}
          </p>
          {sessionNotice && <p className="auth-session-notice" role="status">{sessionNotice}</p>}

          <form
            aria-busy={isSubmitting}
            autoComplete="off"
            className="auth-form"
            onSubmit={authenticatorStep ? verifyAuthenticator : signIn}
          >
            {authenticatorStep ? (
              <>
                {authenticatorFactors.length > 1 && (
                  <>
                    <label htmlFor="authenticator-factor">Authenticator device</label>
                    <select
                      autoComplete="off"
                      id="authenticator-factor"
                      onChange={(event) => {
                        setAuthenticatorFactorId(event.target.value);
                        setAuthenticatorCode("");
                        setError("");
                      }}
                      value={authenticatorFactorId}
                    >
                      {authenticatorFactors.map((factor, index) => (
                        <option key={factor.id} value={factor.id}>
                          {factor.friendly_name || `Authenticator ${index + 1}`}
                        </option>
                      ))}
                    </select>
                  </>
                )}
                <label htmlFor="authenticator-code-1">Authenticator code</label>
                <OneTimeCodeInput
                  autoFocus
                  id="authenticator-code"
                  label="Authenticator code"
                  onChange={setAuthenticatorCode}
                  value={authenticatorCode}
                />
              </>
            ) : (
              <>
                <label htmlFor="service-id">Service ID</label>
                <input
                  autoComplete="new-password"
                  id="service-id"
                  maxLength={32}
                  name="service-id"
                  onChange={(event) => setServiceId(event.target.value)}
                  placeholder="Enter Service ID"
                  required
                  value={serviceId}
                />

                <label htmlFor="password">Access code</label>
                <div className="password-field">
                  <input
                    autoComplete="new-password"
                    id="password"
                    inputMode="numeric"
                    maxLength={6}
                    name="password"
                    onChange={(event) => setPassword(event.target.value.replace(/\D/g, "").slice(0, 6))}
                    pattern="[0-9]{6}"
                    placeholder="Enter access code"
                    required
                    type={showPassword ? "text" : "password"}
                    title="Enter a six-digit access code"
                    value={password}
                  />
                  <button type="button" onClick={() => setShowPassword((visible) => !visible)}>
                    {showPassword ? "Conceal" : "Reveal"}
                  </button>
                </div>
              </>
            )}

            {error && <p className="auth-error" role="alert">{error}</p>}
            <button aria-busy={isSubmitting} className="auth-submit" disabled={isSubmitting} type="submit">
              {isSubmitting && <span aria-hidden="true" className="auth-loading-spinner" />}
              {isSubmitting
                ? (authenticatorStep ? "Verifying code…" : "Establishing access…")
                : (authenticatorStep ? "Verify & continue" : "Establish access")}
            </button>
            {authenticatorStep && (
              <button
                className="auth-mfa-back"
                disabled={isSubmitting}
                onClick={useDifferentCredentials}
                type="button"
              >
                Use a different Service ID
              </button>
            )}
          </form>

          {!authenticatorStep && (
            <p className="auth-switch">
              Awaiting clearance?{" "}
              <button
                onClick={() => setRequestAccessOpen(true)}
                ref={requestAccessTriggerRef}
                type="button"
              >
                Request access
              </button>
            </p>
          )}
        </section>
      </main>
      {requestAccessOpen && (
        <div
          className="auth-modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeRequestAccess();
          }}
        >
          <section
            aria-describedby="request-access-description"
            aria-labelledby="request-access-title"
            aria-modal="true"
            className="auth-request-modal"
            ref={requestAccessModalRef}
            role="dialog"
            tabIndex={-1}
          >
            <button
              aria-label="Close request access dialog"
              className="auth-modal-close"
              onClick={closeRequestAccess}
              ref={requestAccessCloseRef}
              type="button"
            >
              ×
            </button>
            <span className="auth-modal-icon" aria-hidden="true">
              <span />
            </span>
            <p className="auth-kicker">Service access</p>
            <h2 id="request-access-title">Request access</h2>
            <p className="auth-modal-copy" id="request-access-description">
              Contact your administrator to provision your Service ID. Once approved, sign in with your Service ID and six-digit access code.
            </p>
            <button className="auth-submit auth-modal-submit" onClick={closeRequestAccess} type="button">
              Return to sign in
            </button>
          </section>
        </div>
      )}
      {isSubmitting && (
        <div aria-atomic="true" aria-live="polite" className="auth-loading-backdrop" role="status">
          <div className="auth-loading-panel">
            <div className="auth-loading-brand">
              <span aria-hidden="true" className="brand-mini-mark" />
              <span>orbit</span>
            </div>
            <div className="auth-loading-content">
              <span aria-hidden="true" className="auth-loading-orbit"><span /></span>
              <div>
                <p className="auth-loading-label">Secure access</p>
                <strong>{authenticatorStep ? "Verifying your authenticator code" : "Verifying your credentials"}</strong>
                <p className="auth-loading-copy">This should only take a moment.</p>
              </div>
            </div>
          </div>
        </div>
      )}
      <footer className="auth-footer">
        <a href="/">← Back to Orbit home</a>
      </footer>
    </div>
  );
}
