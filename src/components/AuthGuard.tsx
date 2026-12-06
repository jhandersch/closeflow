"use client";
import { translateText } from "@/lib/i18n";


import { useEffect, useState } from "react";
import {
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { signOutWithAudit } from "@/lib/security/sessionEvents";
import { LogoMark } from "@/components/Logo";
import { safeLog } from "@/lib/security/safeLog";

const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const SESSION_ACTIVITY_THROTTLE_MS = 60 * 1000;

export default function AuthGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [securityError, setSecurityError] = useState<string | null>(null);
  const [retrySecurityCheck, setRetrySecurityCheck] = useState(0);

  const nextPath = `${pathname}${
    searchParams.toString()
      ? `?${searchParams.toString()}`
      : ""
  }`;

  useEffect(() => {
    let mounted = true;
    let cleanupIdle: (() => void) | null = null;

    const checkSession = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session) {
          router.replace(
            `/login?next=${encodeURIComponent(nextPath)}`,
          );
          return;
        }

        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user?.user_metadata?.onboarding_completed) {
          router.replace(
            `/onboarding?next=${encodeURIComponent(nextPath)}`,
          );
          return;
        }

        const securityResponse = await fetch("/api/me/security-status", {
          cache: "no-store",
          headers: session.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : {},
        });
        if (!securityResponse.ok) {
          setSecurityError(
            "We could not verify your MFA status. Retry the check or sign out."
          );
          if (mounted) setLoading(false);
          return;
        }

        const securityStatus = (await securityResponse.json()) as {
          requiresMfa?: boolean;
          hasVerifiedTotp?: boolean;
          aal?: string;
        };
        if (
          securityStatus.requiresMfa &&
          (!securityStatus.hasVerifiedTotp || securityStatus.aal !== "aal2")
        ) {
          router.replace(
            `/mfa-setup?next=${encodeURIComponent(nextPath)}`
          );
          return;
        }

        let idleTimer: ReturnType<typeof setTimeout> | null = null;
        let lastActivityAt = Date.now();
        let signingOut = false;

        const signOutAfterInactivity = async () => {
          if (signingOut) return;
          signingOut = true;
          await signOutWithAudit({ scope: "local" });
          router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
        };

        const resetIdleTimer = () => {
          const now = Date.now();
          if (now - lastActivityAt < SESSION_ACTIVITY_THROTTLE_MS) return;
          lastActivityAt = now;
          if (idleTimer) clearTimeout(idleTimer);
          idleTimer = setTimeout(() => {
            void signOutAfterInactivity();
          }, SESSION_IDLE_TIMEOUT_MS);
        };

        idleTimer = setTimeout(() => {
          void signOutAfterInactivity();
        }, SESSION_IDLE_TIMEOUT_MS);
        window.addEventListener("pointerdown", resetIdleTimer);
        window.addEventListener("keydown", resetIdleTimer);
        window.addEventListener("touchstart", resetIdleTimer);

        if (mounted) {
          setSecurityError(null);
          setLoading(false);
        }

        cleanupIdle = () => {
          if (idleTimer) clearTimeout(idleTimer);
          window.removeEventListener("pointerdown", resetIdleTimer);
          window.removeEventListener("keydown", resetIdleTimer);
          window.removeEventListener("touchstart", resetIdleTimer);
        };
      } catch (error) {
        safeLog.error("AUTH GUARD ERROR:", error);

        if (mounted) {
          setSecurityError(
            "We could not verify your session security. Retry the check or sign out."
          );
          setLoading(false);
        }
      }
    };

    void checkSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!session) {
          router.replace(
            `/login?next=${encodeURIComponent(nextPath)}`,
          );
        }
      },
    );

    return () => {
      mounted = false;
      cleanupIdle?.();
      subscription.unsubscribe();
    };
  }, [router, nextPath, retrySecurityCheck]);

  if (securityError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
        <div className="w-full max-w-md rounded-3xl border border-border-subtle bg-surface-1 p-8 shadow-xl">
          <h1 className="text-xl font-semibold">Security check unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-foreground/70">{securityError}</p>
          <div className="mt-6 flex gap-3">
            <button
              type="button"
              onClick={() => {
                setSecurityError(null);
                setLoading(true);
                setRetrySecurityCheck((value) => value + 1);
              }}
              className="rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={async () => {
                await signOutWithAudit({ scope: "local" });
                router.replace("/login");
              }}
              className="rounded-xl border border-border-subtle px-4 py-2 text-sm"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
        <div className="w-full max-w-md rounded-3xl border border-border-subtle bg-surface-1 p-8 shadow-[0_0_0_1px_color-mix(in_oklab,var(--foreground)_8%,transparent)]">
          <div className="flex items-center gap-4">
            <LogoMark size={44} className="animate-pulse" />

            <div>
              <p className="text-xs uppercase tracking-[0.28em] text-cyan-400">
                {translateText("CloseFlow")}</p>

              <h1 className="mt-1 text-xl font-semibold text-foreground">
                {translateText("Loading session...")}</h1>
            </div>
          </div>

          <div className="mt-6 space-y-3">
            <div className="h-3 w-full animate-pulse rounded-full bg-foreground/10" />
            <div className="h-3 w-5/6 animate-pulse rounded-full bg-foreground/10" />
            <div className="h-3 w-2/3 animate-pulse rounded-full bg-foreground/10" />
          </div>

          <p className="mt-6 text-sm leading-7 text-foreground/65">
            {translateText("We are preparing your workspace and restoring your session securely.")}</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
