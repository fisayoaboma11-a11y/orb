"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, Bell, Moon, Sun, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AppIcon, TransactionRow } from "./dashboard-components";
import { DashboardContext } from "./dashboard-context";
import { normalizeFinancialRecords } from "./dashboard-data";
import { getSupabaseClient } from "../../lib/supabase-client";

const navigationGroups = [
  {
    label: "",
    items: [{ href: "/dashboard", label: "Overview", icon: "home" }],
  },
  {
    label: "Banking",
    items: [
      { href: "/dashboard/accounts", label: "Accounts", icon: "accounts" },
      { href: "/dashboard/cards", label: "Cards", icon: "card" },
      { href: "/dashboard/transactions", label: "Transactions", icon: "activity" },
    ],
  },
  {
    label: "Payments",
    items: [
      { href: "/dashboard/transfer", label: "Send money", icon: "transfer" },
      { href: "/dashboard/receive", label: "Receive money", icon: "receive" },
    ],
  },
];

const mobileNavigation = [
  { href: "/dashboard", label: "Home", icon: "home" },
  { href: "/dashboard/accounts", label: "Accounts", icon: "accounts" },
  { href: "/dashboard/cards", label: "Cards", icon: "card" },
  { href: "/dashboard/profile", label: "Profile", icon: "profile" },
];

function isStoredDashboardPreferences(value) {
  return value
    && value.version === 1
    && typeof value.cardLocked === "boolean";
}

function getAuthDisplayName(authUser) {
  const metadata = authUser.user_metadata || {};
  const candidates = [metadata.display_name, metadata.full_name, metadata.name, metadata.service_id];
  return candidates.find((candidate) => typeof candidate === "string" && candidate.trim())?.trim() || "Service member";
}

function getDashboardLoadMessage(error) {
  const errorMessage = `${error?.message || ""} ${error?.details || ""}`;
  if (
    ["PGRST205", "42P01"].includes(error?.code)
    && /orbit_personal_profiles/i.test(errorMessage)
  ) {
    return "Profile storage is not set up yet. Run supabase/migrations/20261204192500_orbit_personal_profiles.sql in your Supabase SQL Editor, then refresh.";
  }

  return typeof navigator !== "undefined" && !navigator.onLine
    ? "You're offline. Check your connection to access your account."
    : "We're unable to access your account right now. Please try again shortly.";
}

export default function DashboardLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState("");
  const [authUserId, setAuthUserId] = useState("");
  const [authorized, setAuthorized] = useState(false);
  const [sessionError, setSessionError] = useState("");
  const [stateLoaded, setStateLoaded] = useState(false);
  const [balanceCents, setBalanceCents] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [accountData, setAccountData] = useState(null);
  const [cardLocked, setCardLocked] = useState(false);
  const [profileImage, setProfileImage] = useState("");
  const [profilePhotoPath, setProfilePhotoPath] = useState(null);
  const [personalProfile, setPersonalProfile] = useState(null);
  const [balancesVisible, setBalancesVisible] = useState(true);
  const [notice, setNotice] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [theme, setTheme] = useState("light");
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const [isSigningOut, setIsSigningOut] = useState(false);
  const notificationMenuRef = useRef(null);
  const notificationButtonRef = useRef(null);
  const signOutModalRef = useRef(null);
  const signOutTriggerRef = useRef(null);
  const signOutCancelRef = useRef(null);
  const signOutInProgressRef = useRef(false);

  useEffect(() => {
    if (notice === "Personal profile saved to Supabase.") setNotice("");
  }, [notice]);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("orbit-theme");
    if (savedTheme === "dark") setTheme("dark");
  }, []);

  useEffect(() => {
    const themeColor = theme === "dark" ? "#080d09" : "#f6f7f0";
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute("content", themeColor);
    });
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    window.localStorage.setItem("orbit-theme", nextTheme);
  }

  useEffect(() => {
    let active = true;
    let activeUserId = "";
    let activeRequestId = 0;
    let initialSessionResolved = false;
    let supabase;

    function handleAuthSession(session) {
      if (!active) return;
      if (!session) {
        if (!initialSessionResolved) return;
        if (signOutInProgressRef.current) return;
        activeUserId = "";
        activeRequestId += 1;
        setAuthUserId("");
        setUser("");
        setStateLoaded(false);
        setAuthorized(false);
        setSessionError("");
        setBalanceCents(0);
        setTransactions([]);
        setAccountData(null);
        setCardLocked(false);
        setProfileImage("");
        setProfilePhotoPath(null);
        setPersonalProfile(null);
        router.replace("/login");
        return;
      }

      if (activeUserId === session.user.id) return;
      activeUserId = session.user.id;
      const requestId = activeRequestId + 1;
      activeRequestId = requestId;
      setAuthorized(false);
      setStateLoaded(false);
      setSessionError("");
      setAuthUserId("");
      setBalanceCents(0);
      setTransactions([]);
      setAccountData(null);
      setCardLocked(false);
      setProfileImage("");
      setProfilePhotoPath(null);
      setPersonalProfile(null);

      const metadataName = getAuthDisplayName(session.user);
      setUser(metadataName);

      async function loadAuthenticatedData() {
        if (!active || activeUserId !== session.user.id || activeRequestId !== requestId) return;
        try {
          const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
          if (assuranceError) throw assuranceError;
          if (assurance?.nextLevel === "aal2" && assurance.currentLevel !== "aal2") {
            router.replace("/login");
            return;
          }

          const preferencesKey = `orbit-dashboard-preferences:${session.user.id}`;
          const savedPreferences = window.sessionStorage.getItem(preferencesKey);
          if (savedPreferences) {
            const parsedPreferences = JSON.parse(savedPreferences);
            if (!isStoredDashboardPreferences(parsedPreferences)) {
              throw new Error("The saved dashboard preferences have an unexpected format.");
            }
            setCardLocked(parsedPreferences.cardLocked);
          }
          window.sessionStorage.removeItem(`orbit-demo-state:${session.user.id}`);

          const [accountResult, transactionResult, cardResult, profileResult] = await Promise.all([
            supabase
              .from("orbit_accounts")
              .select("id, account_type, display_name, currency, account_suffix, routing_number, balance_cents")
              .order("account_type"),
            supabase
              .from("orbit_transactions")
              .select("id, reference_id, status, account_id, merchant, detail, category, spending_category, transaction_date, transaction_time, amount_cents, created_at")
              .order("transaction_date", { ascending: false })
              .order("created_at", { ascending: false }),
            supabase
              .from("orbit_cards")
              .select("id, account_id, card_name, cardholder_name, card_suffix, network, status, created_at")
              .order("created_at", { ascending: false }),
            supabase
              .from("orbit_personal_profiles")
              .select("user_id, display_name, legal_name, contact_email, mobile_phone, date_of_birth, address_line1, address_line2, city, region, postal_code, country, profile_photo_path")
              .eq("user_id", session.user.id)
              .single(),
          ]);
          const queryError = accountResult.error || transactionResult.error || cardResult.error || profileResult.error;
          if (queryError) throw queryError;

          const profile = profileResult.data;
          const profileTextFields = [
            profile?.display_name,
            profile?.legal_name,
            profile?.contact_email,
            profile?.mobile_phone,
            profile?.address_line1,
            profile?.address_line2,
            profile?.city,
            profile?.region,
            profile?.postal_code,
            profile?.country,
          ];
          const photoPath = profile?.profile_photo_path;
          if (
            profile?.user_id !== session.user.id
            || profileTextFields.some((value) => typeof value !== "string")
            || (profile.date_of_birth !== null && (typeof profile.date_of_birth !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(profile.date_of_birth)))
            || (photoPath !== null && photoPath !== `${session.user.id}/profile.jpg`)
          ) {
            throw new Error("Supabase returned an invalid personal profile.");
          }

          const financialData = normalizeFinancialRecords(accountResult.data, transactionResult.data, cardResult.data);
          if (!active || activeUserId !== session.user.id || activeRequestId !== requestId) return;
          setUser(profile.display_name);
          setPersonalProfile({
            legalName: profile.legal_name,
            email: profile.contact_email,
            phone: profile.mobile_phone,
            dateOfBirth: profile.date_of_birth || "",
            address: profile.address_line1,
            addressExtra: profile.address_line2,
            city: profile.city,
            region: profile.region,
            postalCode: profile.postal_code,
            country: profile.country,
          });
          setProfilePhotoPath(photoPath);
          setAccountData(financialData);
          setBalanceCents(financialData.checkingBalanceCents);
          setTransactions(financialData.transactions);
          setAuthUserId(session.user.id);
          setStateLoaded(true);
          setAuthorized(true);
        } catch (error) {
          if (!active || activeUserId !== session.user.id || activeRequestId !== requestId) return;
          console.error("Dashboard account data could not be loaded.", {
            code: error?.code,
            message: error?.message,
            details: error?.details,
          });
          setSessionError(getDashboardLoadMessage(error));
        }
      }

      window.setTimeout(() => {
        void loadAuthenticatedData();
      }, 0);
    }

    try {
      supabase = getSupabaseClient();
    } catch (error) {
      console.error("Dashboard sign-in service is unavailable.", error);
      setSessionError("We're unable to access your account right now. Please try again shortly.");
      return undefined;
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "INITIAL_SESSION") initialSessionResolved = true;
      handleAuthSession(session);
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        console.error("Dashboard sign-in could not be verified.", error);
        setSessionError("We couldn't verify your sign-in. Please sign in again.");
        return;
      }
      handleAuthSession(data.session);
    }).catch((error) => {
      if (!active) return;
      console.error("Dashboard sign-in could not be verified.", error);
      setSessionError(typeof navigator !== "undefined" && !navigator.onLine
        ? "You're offline. Check your connection and try again."
        : "We couldn't verify your sign-in right now. Please try again.");
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [router]);

  useEffect(() => {
    if (!stateLoaded || !authUserId) return undefined;

    let active = true;
    let requestId = 0;
    let refreshTimeout = null;
    const supabase = getSupabaseClient();
    const refreshErrorNotice = "Live balance refresh failed. Refresh the page to try again.";

    async function refreshFinancialData() {
      const currentRequestId = ++requestId;
      const [accountResult, transactionResult, cardResult] = await Promise.all([
        supabase
          .from("orbit_accounts")
          .select("id, account_type, display_name, currency, account_suffix, routing_number, balance_cents")
          .order("account_type"),
        supabase
          .from("orbit_transactions")
          .select("id, reference_id, status, account_id, merchant, detail, category, spending_category, transaction_date, transaction_time, amount_cents, created_at")
          .order("transaction_date", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase
          .from("orbit_cards")
          .select("id, account_id, card_name, cardholder_name, card_suffix, network, status, created_at")
          .order("created_at", { ascending: false }),
      ]);
      const queryError = accountResult.error || transactionResult.error || cardResult.error;
      if (queryError) throw new Error(queryError.message);

      const financialData = normalizeFinancialRecords(accountResult.data, transactionResult.data, cardResult.data);
      if (!active || currentRequestId !== requestId) return;
      setAccountData(financialData);
      setBalanceCents(financialData.checkingBalanceCents);
      setTransactions(financialData.transactions);
      setNotice((current) => current === refreshErrorNotice ? "" : current);
    }

    function scheduleFinancialRefresh() {
      if (refreshTimeout !== null) window.clearTimeout(refreshTimeout);
      refreshTimeout = window.setTimeout(() => {
        refreshTimeout = null;
        void refreshFinancialData().catch((error) => {
          if (!active) return;
          console.error("Live dashboard refresh failed.", error);
          setNotice(refreshErrorNotice);
        });
      }, 100);
    }

    const channel = supabase
      .channel(`orbit-financial-updates-${authUserId}`)
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "orbit_accounts",
        filter: `user_id=eq.${authUserId}`,
      }, scheduleFinancialRefresh)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "orbit_transactions",
        filter: `user_id=eq.${authUserId}`,
      }, scheduleFinancialRefresh)
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "orbit_transactions",
        filter: `user_id=eq.${authUserId}`,
      }, scheduleFinancialRefresh)
      .subscribe((status, error) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          setNotice((current) => current === refreshErrorNotice ? "" : current);
          scheduleFinancialRefresh();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.error("Live dashboard subscription failed.", error);
          setNotice("Live balance updates are unavailable. Refresh the page to see the latest balance.");
        }
      });

    return () => {
      active = false;
      if (refreshTimeout !== null) window.clearTimeout(refreshTimeout);
      void supabase.removeChannel(channel);
    };
  }, [authUserId, stateLoaded]);

  useEffect(() => {
    if (!stateLoaded || !authUserId) return;
    try {
      window.sessionStorage.setItem(
        `orbit-dashboard-preferences:${authUserId}`,
        JSON.stringify({ version: 1, cardLocked }),
      );
    } catch {
      setSessionError("The browser could not save dashboard preferences. Check session storage before continuing.");
    }
  }, [stateLoaded, authUserId, cardLocked]);

  useEffect(() => {
    if (!stateLoaded || !authUserId || !profilePhotoPath) {
      setProfileImage("");
      return undefined;
    }

    let active = true;
    let refreshTimeout;
    const refreshSignedPhotoUrl = async () => {
      const { data, error } = await getSupabaseClient()
        .storage
        .from("orbit-profile-photos")
        .createSignedUrl(profilePhotoPath, 60 * 60);
      if (error) throw new Error(`The profile photo could not be loaded: ${error.message}`);
      if (!data?.signedUrl) throw new Error("Supabase did not return a profile photo URL.");
      if (!active) return;
      setProfileImage(data.signedUrl);
      refreshTimeout = window.setTimeout(() => {
        refreshSignedPhotoUrl().catch((caughtError) => {
          if (!active) return;
          console.error("The profile photo URL could not be refreshed.", caughtError);
          setNotice(caughtError instanceof Error ? caughtError.message : "The profile photo could not be refreshed.");
        });
      }, 45 * 60 * 1000);
    };

    refreshSignedPhotoUrl().catch((caughtError) => {
      if (!active) return;
      console.error("The profile photo could not be loaded.", caughtError);
      setNotice(caughtError instanceof Error ? caughtError.message : "The profile photo could not be loaded.");
    });

    return () => {
      active = false;
      if (refreshTimeout) window.clearTimeout(refreshTimeout);
    };
  }, [authUserId, profilePhotoPath, stateLoaded]);

  useEffect(() => {
    if (!notificationsOpen) return undefined;

    function closeOnOutsideClick(event) {
      if (!notificationMenuRef.current?.contains(event.target)) setNotificationsOpen(false);
    }

    function closeOnEscape(event) {
      if (event.key === "Escape") {
        setNotificationsOpen(false);
        notificationButtonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [notificationsOpen]);

  useEffect(() => {
    setNotificationsOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!signOutOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (isSigningOut) {
      signOutModalRef.current?.focus();
    } else {
      signOutCancelRef.current?.focus();
    }

    function handleSignOutKeyDown(event) {
      if (event.key === "Escape") {
        closeSignOutModal();
      }
      if (event.key === "Tab") {
        const focusable = signOutModalRef.current?.querySelectorAll("button:not(:disabled)");
        const first = focusable?.[0];
        const last = focusable?.[focusable.length - 1];
        if (!focusable?.length) {
          event.preventDefault();
          signOutModalRef.current?.focus();
          return;
        }
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }

    document.addEventListener("keydown", handleSignOutKeyDown);
    return () => {
      document.removeEventListener("keydown", handleSignOutKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [signOutOpen, isSigningOut]);

  async function savePersonalProfile(profile) {
    if (!authUserId) throw new Error("Your sign-in session has expired. Sign in again before changing your profile.");

    const savedProfile = {
      displayName: profile.displayName.trim(),
      legalName: profile.legalName.trim(),
      email: profile.email.trim(),
      phone: profile.phone.trim(),
      dateOfBirth: profile.dateOfBirth || null,
      address: profile.address.trim(),
      addressExtra: profile.addressExtra.trim(),
      city: profile.city.trim(),
      region: profile.region.trim(),
      postalCode: profile.postalCode.trim(),
      country: profile.country.trim(),
    };
    const { data, error } = await getSupabaseClient()
      .from("orbit_personal_profiles")
      .update({
        display_name: savedProfile.displayName,
        legal_name: savedProfile.legalName,
        contact_email: savedProfile.email,
        mobile_phone: savedProfile.phone,
        date_of_birth: savedProfile.dateOfBirth,
        address_line1: savedProfile.address,
        address_line2: savedProfile.addressExtra,
        city: savedProfile.city,
        region: savedProfile.region,
        postal_code: savedProfile.postalCode,
        country: savedProfile.country,
      })
      .eq("user_id", authUserId)
      .select("user_id")
      .maybeSingle();
    if (error) throw new Error(`Profile details could not be saved: ${error.message}`);
    if (data?.user_id !== authUserId) throw new Error("Supabase did not find your profile to update.");

    setUser(savedProfile.displayName);
    setPersonalProfile({
      legalName: savedProfile.legalName,
      email: savedProfile.email,
      phone: savedProfile.phone,
      dateOfBirth: savedProfile.dateOfBirth || "",
      address: savedProfile.address,
      addressExtra: savedProfile.addressExtra,
      city: savedProfile.city,
      region: savedProfile.region,
      postalCode: savedProfile.postalCode,
      country: savedProfile.country,
    });
  }

  async function uploadProfilePhoto(imageBlob) {
    if (!authUserId) throw new Error("Your sign-in session has expired. Sign in again before changing your photo.");

    const profilePhotoPath = `${authUserId}/profile.jpg`;
    const storage = getSupabaseClient().storage.from("orbit-profile-photos");
    const { error: uploadError } = await storage.upload(profilePhotoPath, imageBlob, {
      cacheControl: "3600",
      contentType: "image/jpeg",
      upsert: true,
    });
    if (uploadError) throw new Error(`Profile photo upload failed: ${uploadError.message}`);

    const { data: signedUrlData, error: signedUrlError } = await storage.createSignedUrl(profilePhotoPath, 60 * 60);
    if (signedUrlError) throw new Error(`The photo uploaded, but its private URL could not be created: ${signedUrlError.message}`);
    if (!signedUrlData?.signedUrl) throw new Error("Supabase did not return a private profile photo URL.");

    const { data, error } = await getSupabaseClient()
      .from("orbit_personal_profiles")
      .update({ profile_photo_path: profilePhotoPath })
      .eq("user_id", authUserId)
      .select("user_id")
      .maybeSingle();
    if (error) throw new Error(`The photo uploaded, but your profile could not be updated: ${error.message}`);
    if (data?.user_id !== authUserId) throw new Error("The photo uploaded, but Supabase did not find your profile to update.");

    setProfilePhotoPath(profilePhotoPath);
    setProfileImage(signedUrlData.signedUrl);
  }

  async function removeProfilePhoto() {
    if (!authUserId) throw new Error("Your sign-in session has expired. Sign in again before changing your photo.");

    const profilePhotoPath = `${authUserId}/profile.jpg`;
    const { data, error } = await getSupabaseClient()
      .from("orbit_personal_profiles")
      .update({ profile_photo_path: null })
      .eq("user_id", authUserId)
      .select("user_id")
      .maybeSingle();
    if (error) throw new Error(`The profile photo could not be removed: ${error.message}`);
    if (data?.user_id !== authUserId) throw new Error("Supabase did not find your profile to update.");

    setProfilePhotoPath(null);
    setProfileImage("");
    const { error: removalError } = await getSupabaseClient()
      .storage
      .from("orbit-profile-photos")
      .remove([profilePhotoPath]);
    if (removalError) throw new Error(`Your profile no longer uses this photo, but the stored image could not be deleted: ${removalError.message}`);
  }

  function closeSignOutModal() {
    if (isSigningOut) return;
    setSignOutOpen(false);
    setSignOutError("");
    signOutTriggerRef.current?.focus();
  }

  function requestSignOut(trigger) {
    signOutTriggerRef.current = trigger;
    setSignOutError("");
    setSignOutOpen(true);
  }

  async function confirmSignOut() {
    if (signOutInProgressRef.current) return;
    signOutInProgressRef.current = true;
    setIsSigningOut(true);
    setSignOutError("");
    const signOutStartedAt = Date.now();
    let errorMessage = "";

    try {
      const supabase = getSupabaseClient();
      try {
        const { error } = await supabase.auth.signOut({ scope: "local" });
        if (error) {
          errorMessage = "Sign out could not be completed. Check your connection and try again.";
        }
      } catch {
        errorMessage = "Sign out could not be completed. Check your connection and try again.";
      }
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : "Supabase sign out is unavailable.";
    }

    const remainingLoaderTime = Math.max(0, 5000 - (Date.now() - signOutStartedAt));
    await new Promise((resolve) => setTimeout(resolve, remainingLoaderTime));
    if (errorMessage) {
      signOutInProgressRef.current = false;
      setIsSigningOut(false);
      setSignOutError(errorMessage);
      return;
    }

    setSignOutOpen(false);
    setSignOutError("");
    router.replace("/login");
  }

  async function recordDemoPayment({ payee, amountCents, category, memo = "" }) {
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > balanceCents) {
      throw new RangeError("Enter an amount within the available balance.");
    }
    if (!payee.trim() || !["Transfer", "Bills", "Travel"].includes(category) || typeof memo !== "string" || memo.length > 90) {
      throw new TypeError("Enter a recipient and choose a supported payment type.");
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc("record_orbit_demo_payment", {
      p_payee: payee.trim(),
      p_amount_cents: amountCents,
      p_category: category,
      p_memo: memo.trim(),
    });
    if (error) {
      throw new Error(`Could not save this account activity: ${error.message}`);
    }

    const result = Array.isArray(data) ? data[0] : null;
    const nextBalanceCents = Number(result?.account_balance_cents);
    const transactionAmountCents = Number(result?.amount_cents);
    if (
      !result
      || typeof result.transaction_id !== "string"
      || !Number.isSafeInteger(nextBalanceCents)
      || nextBalanceCents < 0
      || !Number.isSafeInteger(transactionAmountCents)
      || transactionAmountCents !== -amountCents
      || typeof result.merchant !== "string"
      || typeof result.detail !== "string"
      || !["Transfer", "Bills", "Travel"].includes(result.category)
      || typeof result.transaction_date !== "string"
      || !/^\d{4}-\d{2}-\d{2}$/.test(result.transaction_date)
      || typeof result.transaction_time !== "string"
      || typeof result.transaction_created_at !== "string"
    ) {
      throw new Error("The account action was submitted, but Supabase returned an invalid transaction record. Refresh before trying again.");
    }

    const { data: receiptMetadata, error: receiptMetadataError } = await supabase
      .from("orbit_transactions")
      .select("reference_id, status, spending_category")
      .eq("id", result.transaction_id)
      .single();
    if (receiptMetadataError) {
      throw new Error(`The demo activity was saved, but its receipt details could not be loaded: ${receiptMetadataError.message}`);
    }
    if (
      typeof receiptMetadata?.reference_id !== "string"
      || !/^ORB-[A-F0-9]{32}$/.test(receiptMetadata.reference_id)
      || !["completed", "pending", "failed", "reversed"].includes(receiptMetadata.status)
      || typeof receiptMetadata.spending_category !== "string"
    ) {
      throw new Error("The demo activity was saved, but Supabase returned invalid receipt metadata. Refresh before continuing.");
    }

    const transaction = {
      id: result.transaction_id,
      referenceId: receiptMetadata.reference_id,
      merchant: result.merchant,
      detail: result.detail,
      category: result.category,
      spendingCategory: receiptMetadata.spending_category,
      status: receiptMetadata.status,
      accountId: accountData.accounts.find((account) => account.id === "checking").recordId,
      date: result.transaction_date,
      time: result.transaction_time,
      createdAt: result.transaction_created_at,
      amountCents: transactionAmountCents,
      amount: transactionAmountCents / 100,
      balanceAfterCents: nextBalanceCents,
    };

    setTransactions((current) => [transaction, ...current]);
    setBalanceCents(nextBalanceCents);
    setAccountData((current) => current && ({
      ...current,
      checkingBalanceCents: nextBalanceCents,
      accounts: current.accounts.map((account) => account.id === "checking"
        ? { ...account, balanceCents: nextBalanceCents }
        : account),
    }));
    setNotice("Account activity was saved.");
  }

  if (sessionError) {
    return <main className="dashboard-guard"><p>{sessionError}</p><Link href="/login">Return to sign in</Link></main>;
  }
  if (!authorized) {
    return <main className="dashboard-guard" aria-live="polite">Fetching details…</main>;
  }

  const isOverview = pathname === "/dashboard";
  const pageTitles = {
    "/dashboard/accounts": "Accounts",
    "/dashboard/cards": "Your card",
    "/dashboard/convert": "Convert currency",
    "/dashboard/help": "Help & support",
    "/dashboard/profile": "Profile & preferences",
    "/dashboard/receive": "Receive money",
    "/dashboard/transactions": "Transactions",
    "/dashboard/transfer": "Send money",
  };
  const pageTitle = pathname.startsWith("/dashboard/accounts/")
    ? pathname.endsWith("/checking")
      ? "Everyday checking"
      : pathname.endsWith("/savings")
        ? "Orbit savings"
        : "Account details"
    : pathname.startsWith("/dashboard/transactions/")
      ? "Transaction details"
      : pageTitles[pathname] || "Overview";
  const backHref = pathname.startsWith("/dashboard/accounts/")
    ? "/dashboard/accounts"
    : pathname.startsWith("/dashboard/transactions/")
      ? "/dashboard/transactions"
      : "/dashboard";
  const notificationsVisible = isOverview && notificationsOpen;
  const isActive = (href) => pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`));
  const latestNotifications = transactions.slice(0, 5);
  const contextValue = {
    user,
    setUser,
    personalProfile,
    savePersonalProfile,
    uploadProfilePhoto,
    removeProfilePhoto,
    balanceCents,
    transactions,
    setTransactions,
    cardLocked,
    setCardLocked,
    profileImage,
    setProfileImage,
    balancesVisible,
    setBalancesVisible,
    accountData,
    notice,
    setNotice,
    requestSignOut,
    recordDemoPayment,
  };

  return (
    <DashboardContext.Provider value={contextValue}>
      <div className="banking-app" data-theme={theme}>
        <div className={`banking-shell${notificationsVisible ? " notifications-open" : ""}`}>
          <aside className="banking-sidebar">
            <Link className="banking-brand" href="/" aria-label="Orbit home">
              <span className="brand-mini-mark" aria-hidden="true" />
              <span>orbit</span>
            </Link>
            <nav className="banking-navigation" aria-label="Personal banking">
              {navigationGroups.map((group) => (
                <div className="banking-navigation-group" key={group.label || "overview"}>
                  {group.label && <span className="banking-nav-label">{group.label}</span>}
                  {group.items.map((item) => (
                    <Link className={isActive(item.href) ? "active" : ""} href={item.href} key={item.href}>
                      <AppIcon name={item.icon} size={18} />
                      <span>{item.label}</span>
                    </Link>
                  ))}
                </div>
              ))}
            </nav>
            <div className="banking-sidebar-bottom">
              <Link className={`banking-profile-link${isActive("/dashboard/profile") ? " active" : ""}`} href="/dashboard/profile">
                <span className="banking-avatar" aria-hidden="true">
                  {profileImage ? <img alt="" src={profileImage} /> : user.slice(0, 1).toUpperCase()}
                </span>
                <span><b>{user}</b><small>Profile & preferences</small></span>
                <AppIcon name="chevron" size={15} />
              </Link>
              <Link className={`banking-support-link${isActive("/dashboard/help") ? " active" : ""}`} href="/dashboard/help"><AppIcon name="help" size={16} />Help & support</Link>
              <button
                aria-controls="sign-out-dialog"
                aria-expanded={signOutOpen}
                aria-haspopup="dialog"
                className="banking-signout-button"
                onClick={(event) => requestSignOut(event.currentTarget)}
                ref={signOutTriggerRef}
                type="button"
              >
                <AppIcon name="logout" size={16} />
                Sign out
              </button>
            </div>
          </aside>

          <div className={`banking-main${notificationsVisible ? " notifications-open" : ""}`}>
            <div aria-hidden="true" className={`banking-notification-backdrop${notificationsVisible ? " is-open" : ""}`} />
            <header className={`banking-topbar${notificationsVisible ? " is-notifications-open" : ""}${isOverview ? "" : " banking-topbar-page"}`}>
              {isOverview ? (
                <>
                  <Link className="banking-welcome-context" href="/dashboard/profile" aria-label={`Profile and preferences for ${user}`}>
                    <span className="banking-avatar banking-welcome-avatar" aria-hidden="true">
                      {profileImage ? <img alt="" src={profileImage} /> : user.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="banking-welcome-text">Welcome back, <b>{user}</b></span>
                  </Link>
                  <button
                    aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                    className="banking-theme-toggle"
                    onClick={toggleTheme}
                    title={theme === "dark" ? "Light mode" : "Dark mode"}
                    type="button"
                  >
                    {theme === "dark" ? <Sun aria-hidden="true" size={17} /> : <Moon aria-hidden="true" size={17} />}
                  </button>
                  <div className="banking-notification-menu" ref={notificationMenuRef}>
                    <button
                      aria-controls="banking-notification-panel"
                      aria-expanded={notificationsVisible}
                      aria-label="Notifications"
                      className={`banking-notification-button${notificationsVisible ? " active" : ""}`}
                      onClick={() => setNotificationsOpen((open) => !open)}
                      ref={notificationButtonRef}
                      type="button"
                    >
                      <Bell aria-hidden="true" size={18} strokeWidth={1.8} />
                    </button>
                    <section
                      aria-hidden={!notificationsVisible}
                      aria-label="Recent notifications"
                      className={`banking-notification-panel${notificationsVisible ? " is-open" : ""}`}
                      id="banking-notification-panel"
                      inert={!notificationsVisible}
                    >
                      <div className="banking-notification-heading">
                        <div><p className="banking-eyebrow">Latest activity</p><h2>Notifications</h2></div>
                        <span className="banking-notification-count">Last 5</span>
                      </div>
                      <div className="banking-notification-list" onClick={() => setNotificationsOpen(false)}>
                        {latestNotifications.length
                          ? latestNotifications.map((transaction) => <TransactionRow compact key={transaction.id} transaction={transaction} />)
                          : <p className="banking-notification-empty">No recent notifications.</p>}
                      </div>
                      <button
                        aria-label="Close notifications"
                        className="banking-notification-close"
                        onClick={() => {
                          setNotificationsOpen(false);
                          notificationButtonRef.current?.focus();
                        }}
                        type="button"
                      >
                        <X aria-hidden="true" size={15} />
                        <span>Close</span>
                      </button>
                    </section>
                  </div>
                </>
              ) : (
                <>
                  <Link aria-label={`Back to ${backHref === "/dashboard" ? "overview" : backHref.endsWith("accounts") ? "accounts" : "transactions"}`} className="banking-topbar-back" href={backHref}>
                    <ArrowLeft aria-hidden="true" size={18} strokeWidth={1.8} />
                  </Link>
                  <span className="banking-topbar-page-title">{pageTitle}</span>
                  <button
                    aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                    className="banking-theme-toggle"
                    onClick={toggleTheme}
                    title={theme === "dark" ? "Light mode" : "Dark mode"}
                    type="button"
                  >
                    {theme === "dark" ? <Sun aria-hidden="true" size={17} /> : <Moon aria-hidden="true" size={17} />}
                  </button>
                </>
              )}
            </header>

            <main className="banking-content">
              {notice && <div className="banking-notice" role="status"><span>{notice}</span><button aria-label="Dismiss notice" onClick={() => setNotice("")} type="button">×</button></div>}
              {children}
            </main>

            <nav className="banking-mobile-nav" aria-label="Personal banking">
              {mobileNavigation.map((item) => (
                <Link className={isActive(item.href) ? "active" : ""} href={item.href} key={item.href}>
                  <AppIcon name={item.icon} size={18} />
                  <span>{item.label}</span>
                </Link>
              ))}
            </nav>
          </div>
        </div>
        {signOutOpen && (
          <div
            className="signout-modal-backdrop"
            onClick={(event) => {
              if (!isSigningOut && event.target === event.currentTarget) closeSignOutModal();
            }}
          >
            <section
              aria-describedby="sign-out-description"
              aria-labelledby="sign-out-title"
              aria-modal="true"
              aria-busy={isSigningOut}
              className="signout-modal"
              id="sign-out-dialog"
              ref={signOutModalRef}
              role="dialog"
              tabIndex={-1}
            >
              <span className="signout-modal-icon"><AppIcon name="logout" size={20} /></span>
              <p className="banking-eyebrow">End session</p>
              <h2 id="sign-out-title">Sign out of Orbit?</h2>
              <p className="signout-modal-copy" id="sign-out-description">
                Your session will end. You’ll need your Service ID and access code to sign in again.
              </p>
              {signOutError && <p className="signout-modal-error" role="alert">{signOutError}</p>}
              <div className="signout-modal-actions">
                <button className="signout-cancel-button" disabled={isSigningOut} onClick={closeSignOutModal} ref={signOutCancelRef} type="button">
                  Stay signed in
                </button>
                <button className="signout-confirm-button" disabled={isSigningOut} onClick={confirmSignOut} type="button">
                  {isSigningOut && <span aria-hidden="true" className="signout-loading-spinner" />}
                  {isSigningOut ? "Signing out…" : "Sign out"}
                </button>
              </div>
            </section>
          </div>
        )}
        {isSigningOut && (
          <div aria-atomic="true" aria-live="polite" className="auth-loading-backdrop" role="status">
            <div className="auth-loading-panel">
              <div className="auth-loading-brand">
                <span aria-hidden="true" className="brand-mini-mark" />
                <span>orbit</span>
              </div>
              <div className="auth-loading-content">
                <span aria-hidden="true" className="auth-loading-orbit"><span /></span>
                <div>
                  <p className="auth-loading-label">Secure session</p>
                  <strong>Securing your session</strong>
                  <p className="auth-loading-copy">Your session is ending. You’ll be returned to sign in shortly.</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardContext.Provider>
  );
}
