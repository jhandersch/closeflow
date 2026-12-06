"use client";
import { translateText } from "@/lib/i18n";

import { useEffect } from "react";
import { LogoMark } from "@/components/Logo";
import { safeLog } from "@/lib/security/safeLog";
export default function Error({ error, reset }: {
    error: Error & {
        digest?: string;
    };
    reset: () => void;
}) {
    useEffect(() => {
        safeLog.error(error);
        const report = async () => {
            try {
                await fetch("/api/monitoring/errors", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        source: "client",
                        level: "error",
                        message: error.message || "Unknown client rendering error",
                        stack: error.stack || null,
                        digest: error.digest || null,
                        pathname: window.location.pathname,
                        details: {
                            userAgent: window.navigator.userAgent,
                        },
                    }),
                });
            }
            catch {
                // Best-effort reporting only.
            }
        };
        void report();
    }, [error]);
    return (<div className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
      <div className="w-full max-w-xl rounded-3xl border border-rose-500/20 bg-surface-1 p-10 shadow-2xl">
        <LogoMark size={40} className="mb-6" />
        <p className="text-sm uppercase tracking-[0.3em] text-rose-400">{translateText("Something went wrong")}</p>
        <h1 className="mt-4 text-4xl font-semibold">{translateText("We hit an unexpected issue")}</h1>
        <p className="mt-4 text-base leading-7 text-foreground/65">
          {translateText("The app could not render this view. A retry usually resolves it quickly.")}</p>
        <button onClick={() => reset()} className="cf-btn-primary mt-8">
          {translateText("Try again")}</button>
      </div>
    </div>);
}
