"use client";
import { translateText } from "@/lib/i18n";


import { useEffect, useState } from "react";
import {
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { LogoMark } from "@/components/Logo";
import { createSessionIdleMonitor } from "@/lib/sessionIdleMonitor";
import { createSessionActivityReporter } from "@/lib/sessionActivityReporter";
import { listenForSessionActivity } from "@/lib/sessionActivityEvents";

const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const SESSION_ACTIVITY_REPORT_INTERVAL_MS = 60 * 1000;

export default function AuthGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(true);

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

        if (!mounted) return;
        let signingOut = false;

        const signOutAfterInactivity = async () => {
          if (signingOut) return;
          signingOut = true;
          setLoading(true);
          try {
            const { error } = await supabase.auth.signOut({ scope: "local" });
            if (error) console.warn("Local session sign-out failed.");
          } catch {
            console.warn("Local session sign-out failed.");
          } finally {
            router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
          }
        };

        const reporter = createSessionActivityReporter({
          now: Date.now,
          intervalMs: SESSION_ACTIVITY_REPORT_INTERVAL_MS,
          send: async () => {
            const { data, error } = await supabase.rpc("touch_active_auth_session");
            if (error?.code === "PT403") return "expired";
            if (error) return "unavailable";
            return data === true ? "active" : "expired";
          },
        });
        const initialActivity = await reporter.report();
        if (!mounted) return;
        if (initialActivity === "expired") {
          await signOutAfterInactivity();
          return;
        }

        const idle = createSessionIdleMonitor({
          timeoutMs: SESSION_IDLE_TIMEOUT_MS,
          now: Date.now,
          schedule: (delay, callback) => {
            const timer = setTimeout(callback, delay);
            return () => clearTimeout(timer);
          },
          onTimeout: () => { void signOutAfterInactivity(); },
        });
        const onVisible = () => {
          if (document.visibilityState === "visible") idle.check();
        };
        let lastReportCheckAt = Number.NEGATIVE_INFINITY;
        const onActivity = () => {
          idle.activity();
          if (signingOut) return;
          const time = Date.now();
          if (time >= lastReportCheckAt && time - lastReportCheckAt < 1000) return;
          lastReportCheckAt = time;
          void reporter.report().then(result => {
            if (mounted && result === "expired") void signOutAfterInactivity();
          });
        };
        const stopListening = listenForSessionActivity(window, onActivity);
        window.addEventListener("pageshow", idle.check);
        document.addEventListener("visibilitychange", onVisible);

        if (mounted) {
          setLoading(false);
        }

        cleanupIdle = () => {
          idle.dispose();
          stopListening();
          window.removeEventListener("pageshow", idle.check);
          document.removeEventListener("visibilitychange", onVisible);
        };
      } catch (error) {
        console.error("AUTH GUARD ERROR:", error);

        if (mounted) {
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
  }, [router, nextPath]);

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
