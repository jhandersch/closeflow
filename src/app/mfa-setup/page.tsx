"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { LogoMark } from "@/components/Logo";
import { supabase } from "@/lib/supabase/client";
import { signOutWithAudit } from "@/lib/security/sessionEvents";
import { sanitizeNextPath } from "@/lib/safeRedirect";
import { safeLog } from "@/lib/security/safeLog";

type Factor = { id: string; status: string; factor_type?: string };
type MfaApi = {
  listFactors?: () => Promise<{
    data: { totp?: Factor[] } | null;
    error: { message?: string } | null;
  }>;
  enroll?: (params: {
    factorType: "totp";
    friendlyName: string;
    issuer: string;
  }) => Promise<{
    data: { id: string; totp?: { qr_code?: string } } | null;
    error: { message?: string } | null;
  }>;
  challengeAndVerify?: (params: {
    factorId: string;
    code: string;
  }) => Promise<{ error: { message?: string } | null }>;
  getAuthenticatorAssuranceLevel?: () => Promise<{
    data: { currentLevel?: string } | null;
    error: { message?: string } | null;
  }>;
};

type Step = "loading" | "enroll" | "challenge" | "recovery" | "error";

export default function MfaSetupPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedNext = sanitizeNextPath(searchParams.get("next"));
  const nextPath = requestedNext || "/dashboard";
  const [step, setStep] = useState<Step>("loading");
  const [error, setError] = useState<string | null>(null);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [savedCodes, setSavedCodes] = useState(false);
  const [busy, setBusy] = useState(false);

  const getMfaApi = useCallback(
    () => (supabase.auth as unknown as { mfa?: MfaApi }).mfa || null,
    [],
  );

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token
      ? { Authorization: `Bearer ${session.access_token}` }
      : {};
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
        return;
      }

    const response = await fetch("/api/me/security-status", {
      cache: "no-store",
      headers: await getAuthHeaders(),
    });
    if (!response.ok) {
      setError("We could not verify your MFA status. Retry or sign out.");
      setStep("error");
      return;
    }
    const status = (await response.json()) as {
      requiresMfa?: boolean;
      hasVerifiedTotp?: boolean;
      aal?: string;
    };
    if (!status.requiresMfa) {
      router.replace(nextPath);
      return;
    }
    if (status.aal === "aal2" && status.hasVerifiedTotp) {
      router.replace(nextPath);
      return;
    }

    const mfaApi = getMfaApi();
    if (!mfaApi?.listFactors) {
      setError("MFA is unavailable in this environment.");
      setStep("error");
      return;
    }
    const { data: factorsData, error: factorsError } = await mfaApi.listFactors();
    if (factorsError || !factorsData) {
      setError("We could not load your registered MFA factors.");
      setStep("error");
      return;
    }
    const verifiedFactor = (factorsData.totp || []).find(
      (factor) => factor.status === "verified",
    );
    if (verifiedFactor) {
      setFactorId(verifiedFactor.id);
      setStep("challenge");
      return;
    }
    setStep("enroll");
    } catch (loadError) {
      safeLog.error("MFA SETUP STATUS ERROR:", loadError);
      setError("We could not load your MFA setup. Retry or sign out.");
      setStep("error");
    }
  }, [getAuthHeaders, getMfaApi, nextPath, router]);

  useEffect(() => {
    void Promise.resolve().then(loadStatus);
  }, [loadStatus]);

  const startEnrollment = async () => {
    const mfaApi = getMfaApi();
    if (!mfaApi?.enroll) {
      setError("MFA enrollment is unavailable.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { data, error: enrollError } = await mfaApi.enroll({
        factorType: "totp",
        friendlyName: "CloseFlow Authenticator",
        issuer: "CloseFlow",
      });
      if (enrollError || !data?.id) {
        setError(enrollError?.message || "Could not start MFA enrollment.");
        return;
      }
      setFactorId(data.id);
      setQrCode(data.totp?.qr_code || null);
    } catch (enrollFailure) {
      safeLog.error("MFA ENROLLMENT ERROR:", enrollFailure);
      setError("Could not start MFA enrollment. Retry the request.");
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async () => {
    const mfaApi = getMfaApi();
    if (!mfaApi?.challengeAndVerify || !factorId || !code.trim()) {
      setError("Enter the code from your authenticator app.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
    const { error: verifyError } = await mfaApi.challengeAndVerify({
      factorId,
      code: code.trim(),
    });
    if (verifyError) {
      setBusy(false);
      setError(verifyError.message || "The authenticator code was not accepted.");
      return;
    }
    const { data: aalData, error: aalError } =
      (await mfaApi.getAuthenticatorAssuranceLevel?.()) || {
        data: null,
        error: null,
      };
    if (aalError || aalData?.currentLevel !== "aal2") {
      setBusy(false);
      setError("MFA verification did not establish an AAL2 session.");
      return;
    }

    setCode("");
    setQrCode(null);
    if (step === "enroll") {
      const response = await fetch("/api/security/recovery-codes/regenerate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeaders()),
        },
        body: JSON.stringify({}),
      });
      const data = response.ok
        ? ((await response.json()) as { codes?: string[] })
        : null;
      if (!data?.codes?.length) {
        setBusy(false);
        setError("MFA is active, but recovery codes could not be generated. Retry from Security Settings before leaving this page.");
        return;
      }
      setRecoveryCodes(data.codes);
      setStep("recovery");
      setBusy(false);
      return;
    }

    setBusy(false);
    router.replace(nextPath);
    } catch (verificationFailure) {
      safeLog.error("MFA VERIFICATION ERROR:", verificationFailure);
      setBusy(false);
      setError("MFA verification failed. Check your connection and try again.");
    }
  };

  const replaceLostFactors = async () => {
    if (!recoveryCode.trim()) {
      setError("Enter one unused recovery code.");
      return;
    }
    if (!window.confirm("This will remove every registered MFA factor and sign out all sessions. Continue only if you lost your authenticator.")) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
    const response = await fetch("/api/security/mfa/recover", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(await getAuthHeaders()),
      },
      body: JSON.stringify({ code: recoveryCode.trim() }),
    });
    if (!response.ok) {
      setBusy(false);
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(response.status === 400 ? "Invalid recovery code." : payload?.error || "Could not reset MFA factors.");
      return;
    }
    await signOutWithAudit({ scope: "local" });
    router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
    } catch (recoveryFailure) {
      safeLog.error("MFA RECOVERY ERROR:", recoveryFailure);
      setBusy(false);
      setError("Recovery could not be completed. If the code was accepted, it may have been consumed; use another unused code or contact support.");
    }
  };

  if (step === "loading") {
    return <main className="flex min-h-screen items-center justify-center p-6"><LogoMark size={44} className="animate-pulse" /></main>;
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-10 text-foreground">
      <section className="w-full max-w-xl rounded-3xl border border-border-subtle bg-surface-1 p-7 shadow-xl sm:p-9">
        <LogoMark size={42} />
        <p className="mt-6 text-xs font-semibold uppercase tracking-[0.24em] text-cyan-400">CloseFlow security</p>
        <h1 className="mt-2 text-2xl font-semibold">
          {step === "challenge" ? "Verify your authenticator" : step === "recovery" ? "Save your recovery codes" : "Set up an authenticator"}
        </h1>
        <p className="mt-3 text-sm leading-6 text-foreground/70">
          {step === "challenge"
            ? "A verified authenticator is required to continue. Enter its current six-digit code."
            : step === "recovery"
              ? "These codes are shown once. Store them in a password manager before continuing."
              : "Workspace owners, admins, and platform admins must verify a TOTP authenticator before using protected workspace data."}
        </p>

        {error ? <p role="alert" className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</p> : null}

        {step === "error" ? (
          <div className="mt-6 flex gap-3">
            <button type="button" onClick={() => { setError(null); setStep("loading"); void loadStatus(); }} className="rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950">Retry</button>
            <button type="button" onClick={async () => { await signOutWithAudit({ scope: "local" }); router.replace("/login"); }} className="rounded-xl border border-border-subtle px-4 py-2 text-sm">Sign out</button>
          </div>
        ) : null}

        {step === "enroll" ? (
          <div className="mt-6">
            {qrCode ? (
              <>
                <Image
                  src={qrCode.startsWith("data:") ? qrCode : `data:image/svg+xml;utf8,${encodeURIComponent(qrCode)}`}
                  alt="Authenticator setup QR code"
                  width={224}
                  height={224}
                  unoptimized
                  className="mx-auto h-56 w-56 rounded-xl bg-white p-3"
                />
                <label className="mt-5 block text-sm font-medium" htmlFor="enroll-code">Enter the six-digit code to confirm setup</label>
                <input id="enroll-code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} className="mt-2 w-full rounded-xl border border-border-subtle bg-surface-2 px-4 py-3" />
                <button type="button" disabled={busy} onClick={() => void verifyCode()} className="mt-4 w-full rounded-xl bg-cyan-500 px-4 py-3 text-sm font-semibold text-slate-950 disabled:opacity-50">{busy ? "Verifying…" : "Verify and continue"}</button>
              </>
            ) : (
              <button type="button" disabled={busy} onClick={() => void startEnrollment()} className="mt-2 w-full rounded-xl bg-cyan-500 px-4 py-3 text-sm font-semibold text-slate-950 disabled:opacity-50">{busy ? "Starting…" : "Start TOTP setup"}</button>
            )}
          </div>
        ) : null}

        {step === "challenge" ? (
          <div className="mt-6">
            <label className="block text-sm font-medium" htmlFor="challenge-code">Authenticator code</label>
            <input id="challenge-code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} className="mt-2 w-full rounded-xl border border-border-subtle bg-surface-2 px-4 py-3" />
            <button type="button" disabled={busy} onClick={() => void verifyCode()} className="mt-4 w-full rounded-xl bg-cyan-500 px-4 py-3 text-sm font-semibold text-slate-950 disabled:opacity-50">{busy ? "Verifying…" : "Verify and continue"}</button>
            <details className="mt-6 rounded-xl border border-border-subtle p-4">
              <summary className="cursor-pointer text-sm font-medium">Lost your authenticator?</summary>
              <p className="mt-3 text-sm leading-6 text-foreground/70">Use one unused recovery code to remove all registered factors. You will be signed out everywhere and must sign in again to enroll a replacement.</p>
              <label className="mt-4 block text-sm font-medium" htmlFor="recovery-code">Recovery code</label>
              <input id="recovery-code" autoComplete="one-time-code" value={recoveryCode} onChange={(event) => setRecoveryCode(event.target.value)} className="mt-2 w-full rounded-xl border border-border-subtle bg-surface-2 px-4 py-3" />
              <button type="button" disabled={busy} onClick={() => void replaceLostFactors()} className="mt-4 w-full rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-200 disabled:opacity-50">{busy ? "Resetting factors…" : "Replace lost authenticator"}</button>
            </details>
          </div>
        ) : null}

        {step === "recovery" ? (
          <div className="mt-6">
            <div className="grid gap-2 rounded-xl border border-border-subtle bg-surface-2 p-4 font-mono text-sm sm:grid-cols-2">
              {recoveryCodes.map((item) => <p key={item}>{item}</p>)}
            </div>
            <label className="mt-5 flex items-start gap-3 text-sm leading-6">
              <input type="checkbox" checked={savedCodes} onChange={(event) => setSavedCodes(event.target.checked)} className="mt-1" />
              <span>I stored these recovery codes somewhere safe.</span>
            </label>
            <button type="button" disabled={!savedCodes} onClick={() => router.replace(nextPath)} className="mt-4 w-full rounded-xl bg-cyan-500 px-4 py-3 text-sm font-semibold text-slate-950 disabled:opacity-50">Continue to CloseFlow</button>
          </div>
        ) : null}

        <button type="button" onClick={async () => { await signOutWithAudit({ scope: "local" }); router.replace("/login"); }} className="mt-6 text-sm text-foreground/60 underline">Sign out</button>
      </section>
    </main>
  );
}
