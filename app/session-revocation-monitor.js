"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { getSupabaseClient } from "../lib/supabase-client";

const sessionCheckIntervalMs = 3000;

export default function SessionRevocationMonitor() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname?.startsWith("/dashboard")) return undefined;

    let active = true;
    let checkInProgress = false;
    let lastReportedError = "";
    let revocationHandled = false;
    let supabase;

    try {
      supabase = getSupabaseClient();
    } catch (error) {
      console.error("Session revocation monitoring could not start.", error);
      return undefined;
    }

    function reportError(error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message !== lastReportedError) {
        console.error("Session revocation check failed.", error);
        lastReportedError = message;
      }
    }

    async function checkSession() {
      if (!active || checkInProgress || document.visibilityState === "hidden" || revocationHandled) return;
      checkInProgress = true;

      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) {
          reportError(sessionError);
          return;
        }
        if (!sessionData.session) {
          lastReportedError = "";
          return;
        }

        const { data: isActive, error: checkError } = await supabase.rpc("orbit_is_my_auth_session_active");
        if (checkError) {
          reportError(checkError);
          return;
        }
        if (isActive !== true) {
          revocationHandled = true;
          const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
          if (signOutError) reportError(signOutError);
          window.location.replace("/login?session=revoked");
          return;
        }

        lastReportedError = "";
      } catch (error) {
        reportError(error);
      } finally {
        checkInProgress = false;
      }
    }

    const intervalId = window.setInterval(() => {
      void checkSession();
    }, sessionCheckIntervalMs);
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) window.setTimeout(() => void checkSession(), 0);
    });
    document.addEventListener("visibilitychange", checkSession);
    void checkSession();

    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", checkSession);
      subscription.unsubscribe();
    };
  }, [pathname]);

  return null;
}