"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAppPreferences } from "@/components/AppPreferencesProvider";
import { supabase } from "@/lib/supabase/client";
import Logo from "@/components/Logo";
import { getUserFacingErrorMessage } from "@/lib/errorRecovery";
import SiteFooter from "@/components/SiteFooter";
import { translateText } from "@/lib/i18n";
import HCaptchaWidget from "@/components/HCaptchaWidget";

import { sanitizeNextPath } from "@/lib/safeRedirect";
import { changePasswordAndRevokeSessions } from "@/lib/passwordChange";
import { exceedsManagedPasswordByteLimit } from "@/lib/security/passwordPolicy.mjs";
import {
    canUseManagedPasswordAuth,
    getEnabledOAuthProviders,
    isArgon2idAuthEnabled,
} from "@/lib/security/authMode.mjs";

type MfaFactor = {
    id: string;
    status: "verified" | "unverified";
    factor_type?: string;
    friendly_name?: string;
};

type MfaApi = {
    getAuthenticatorAssuranceLevel?: () => Promise<{
        data: {
            currentLevel?: "aal1" | "aal2" | null;
            nextLevel?: "aal1" | "aal2" | null;
        } | null;
        error?: { message?: string } | null;
    }>;

    listFactors?: () => Promise<{
        data: {
            totp?: MfaFactor[];
        } | null;
        error?: { message?: string } | null;
    }>;

    challengeAndVerify?: (params: {
        factorId: string;
        code: string;
    }) => Promise<{
        error?: { message?: string } | null;
    }>;
};
type LoginMode = "login" | "signup" | "forgot" | "reset" | "magic" | "mfa";

export default function LoginPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { t, language } = useAppPreferences();

    const nextPath = sanitizeNextPath(searchParams.get("next"));

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [fullName, setFullName] = useState("");
    const [username, setUsername] = useState("");
    const [passwordConfirm, setPasswordConfirm] = useState("");

    const initialMode: LoginMode = searchParams.get("mode") === "mfa" ? "mfa" : "login";
    const [mode, setMode] = useState<LoginMode>(initialMode);
    const modeRef = useRef<LoginMode>(initialMode);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    const [mfaCode, setMfaCode] = useState("");
    const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
    const [mfaRecoveryCode, setMfaRecoveryCode] = useState("");
    const [useRecoveryCode, setUseRecoveryCode] = useState(false);
    const [mfaForPasswordReset, setMfaForPasswordReset] = useState(false);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const [captchaResetKey, setCaptchaResetKey] = useState(0);
    const captchaSiteKey =
        process.env.NEXT_PUBLIC_CAPTCHA_SITE_KEY?.trim() || "";
    const passkeySignInEnabled =
        process.env.NEXT_PUBLIC_PASSKEY_AUTH_ENABLED === "true";
    const argon2idAuthEnabled = isArgon2idAuthEnabled(
        process.env.NEXT_PUBLIC_ARGON2ID_AUTH_ENABLED
    );

    function getMfaApi(): MfaApi | null {
        return (supabase.auth as unknown as { mfa?: MfaApi }).mfa || null;
    }

    /*
     * Prevent the normal authenticated-user redirect while MFA
     * is being completed.
     */
    const mfaPending = mode === "mfa";

    const changeMode = useCallback((nextMode: LoginMode) => {
        if (
            !canUseManagedPasswordAuth(argon2idAuthEnabled) &&
            nextMode !== "login" &&
            nextMode !== "mfa"
        ) {
            return;
        }
        if (nextMode === modeRef.current) return;
        modeRef.current = nextMode;
        setMode(nextMode);
    }, [argon2idAuthEnabled]);

    useEffect(() => {
        const modeParam = searchParams.get("mode");
        const oauthError = searchParams.get("oauthError");
        const queryType = searchParams.get("type");

        if (oauthError) {
            setError(oauthError);
        }

        const initRecoverySession = async () => {
            const hashParams = new URLSearchParams(
                window.location.hash.replace("#", "")
            );

            const hashType = hashParams.get("type");

            const isRecoveryFlow =
                modeParam === "reset" ||
                queryType === "recovery" ||
                hashType === "recovery";

            if (
                isRecoveryFlow &&
                !canUseManagedPasswordAuth(argon2idAuthEnabled)
            ) {
                await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
                changeMode("login");
                setError(
                    t(
                        "auth.argon2idProviderOnly",
                        "Manage your password through your company identity provider."
                    )
                );
                return;
            }

            if (!isRecoveryFlow) {
                return;
            }

            changeMode("reset");
            setError(null);
            setSuccess(null);

            await new Promise((resolve) => setTimeout(resolve, 500));

            const {
                data: { session },
            } = await supabase.auth.getSession();

            if (!session) {
                setError(
                    t(
                        "auth.recoverySessionMissing",
                        "Recovery session missing. Open the reset link again."
                    )
                );
                changeMode("forgot");
                return;
            }

            const mfaApi = getMfaApi();
            if (!mfaApi?.getAuthenticatorAssuranceLevel) {
                setError(
                    t(
                        "auth.mfaStatusFailed",
                        "Could not determine two-factor authentication status"
                    )
                );
                return;
            }

            const { data: aalData, error: aalError } =
                await mfaApi.getAuthenticatorAssuranceLevel();
            if (aalError) {
                setError(
                    aalError.message ||
                        t(
                            "auth.mfaStatusFailed",
                            "Could not determine two-factor authentication status"
                        )
                );
                return;
            }

            if (
                aalData?.nextLevel === "aal2" &&
                aalData.currentLevel !== "aal2"
            ) {
                const { data: factorsData, error: factorsError } =
                    await mfaApi.listFactors?.() || {
                        data: null,
                        error: null,
                    };
                if (factorsError) {
                    setError(
                        factorsError.message ||
                            t(
                                "auth.mfaFactorsFailed",
                                "Could not load two-factor authentication"
                            )
                    );
                    return;
                }

                const verifiedFactor = (factorsData?.totp || []).find(
                    (factor) => factor.status === "verified"
                );
                if (!verifiedFactor?.id) {
                    setError(
                        t(
                            "auth.twoFactorNotConfigured",
                            "2FA is required but no verified TOTP factor is configured"
                        )
                    );
                    return;
                }

                setMfaForPasswordReset(true);
                setMfaFactorId(verifiedFactor.id);
                setMfaCode("");
                setUseRecoveryCode(false);
                changeMode("mfa");
                setError(null);
                setSuccess(
                    t(
                        "auth.twoFactorCodeRequired",
                        "Enter the 6-digit code from your authenticator app to continue."
                    )
                );
                return;
            }

            setMfaForPasswordReset(false);
            changeMode("reset");
            setError(null);
            setSuccess(
                t(
                    "auth.recoveryVerified",
                    "Recovery link verified. Set your new password."
                )
            );
        };

        void initRecoverySession();
    }, [argon2idAuthEnabled, changeMode, searchParams, t]);

    /*
     * Only redirect already authenticated users when we are NOT
     * in the MFA step.
     *
     * This prevents the session created by signInWithPassword()
     * from immediately bypassing the MFA screen.
     */
    useEffect(() => {
        const checkUser = async () => {
            if (
                mfaPending ||
                mode === "reset" ||
                searchParams.get("mode") === "reset" ||
                searchParams.get("type") === "recovery"
            ) {
                return;
            }

            const {
                data: { user },
            } = await supabase.auth.getUser();

            if (!user) {
                return;
            }

            if (user.user_metadata?.onboarding_completed) {
                router.replace(nextPath || "/dashboard");
            } else {
                const onboardingTarget = nextPath
                    ? `/onboarding?next=${encodeURIComponent(nextPath)}`
                    : "/onboarding";

                router.replace(onboardingTarget);
            }
        };

        void checkUser();
    }, [mode, mfaPending, nextPath, router, searchParams]);

    const getAuthRedirectPath = () => {
        const callbackUrl = new URL(
            "/auth/callback",
            window.location.origin
        );

        if (nextPath) {
            callbackUrl.searchParams.set("next", nextPath);
        }
        callbackUrl.searchParams.set("language", language);

        return callbackUrl.toString();
    };

    const startOAuth = async (provider: "google" | "azure" | "keycloak") => {
        if (!getEnabledOAuthProviders(argon2idAuthEnabled).includes(provider)) {
            return;
        }
        setLoading(true);
        setError(null);
        setSuccess(null);

        const { error } = await supabase.auth.signInWithOAuth({
            provider,
            options: {
                redirectTo: getAuthRedirectPath(),
                ...(provider === "keycloak"
                    ? { scopes: "openid email profile" }
                    : {}),
            },
        });

        if (error) {
            setError(
                error.message ||
                    t("auth.oauthFailed", "OAuth login failed")
            );
            setLoading(false);
        }
    };

    const sendMagicLink = async () => {
        if (!canUseManagedPasswordAuth(argon2idAuthEnabled)) {
            setError(
                t(
                    "auth.argon2idProviderOnly",
                    "Manage your password through your company identity provider."
                )
            );
            return;
        }

        if (!email.trim()) {
            setError(
                t("auth.emailRequired", "Email is required")
            );
            return;
        }

        if (!captchaSiteKey) {
            setError(
                t(
                    "auth.captchaNotConfigured",
                    "CAPTCHA is not configured for this deployment."
                )
            );
            return;
        }

        if (!captchaToken) {
            setError(
                t(
                    "auth.captchaRequired",
                    "Complete the CAPTCHA verification before continuing."
                )
            );
            return;
        }

        setLoading(true);
        setError(null);
        setSuccess(null);
        let captchaAttempted = false;
        try {
            captchaAttempted = true;
            const { error } = await supabase.auth.signInWithOtp({
                email: email.trim(),
                options: {
                    emailRedirectTo: getAuthRedirectPath(),
                    captchaToken,
                    data: { language },
                },
            });

            if (error) {
                setError(
                    error.message ||
                        t(
                            "auth.magicLinkFailed",
                            "Could not send magic link"
                        )
                );
            } else {
                setSuccess(
                    t(
                        "auth.magicLinkSent",
                        "Magic link sent. Check your inbox."
                    )
                );
                changeMode("login");
            }
        } catch (error) {
            setError(
                getUserFacingErrorMessage(
                    error,
                    t("auth.magicLinkFailed", "Could not send magic link")
                )
            );
        } finally {
            setLoading(false);
            if (captchaAttempted) {
                setCaptchaToken(null);
                setCaptchaResetKey((value) => value + 1);
            }
        }
    };

    const startMfaIfRequired = async (): Promise<boolean> => {
        const mfaApi = getMfaApi();

        if (!mfaApi?.getAuthenticatorAssuranceLevel || !mfaApi.listFactors) {
            return false;
        }

        const { data: aalData, error: aalError } =
            await mfaApi.getAuthenticatorAssuranceLevel();

        if (aalError) {
            throw new Error(
                aalError.message ||
                    t(
                        "auth.mfaStatusFailed",
                        "Could not determine two-factor authentication status"
                    )
            );
        }

        /*
         * If the current session is already AAL2, MFA has already
         * been completed and we can continue normally.
         */
        if (aalData?.currentLevel === "aal2") {
            return false;
        }

        /*
         * nextLevel === aal2 means Supabase has an MFA factor
         * configured for this user and the session needs to
         * complete the second authentication factor.
         */
        if (aalData?.nextLevel !== "aal2") {
            return false;
        }

        const { data: factorsData, error: factorsError } =
            await mfaApi.listFactors();

        if (factorsError) {
            throw new Error(
                factorsError.message ||
                    t(
                        "auth.mfaFactorsFailed",
                        "Could not load two-factor authentication"
                    )
            );
        }

        const verifiedFactor = (factorsData?.totp || []).find(
            (factor) => factor.status === "verified"
        );
        if (!verifiedFactor?.id) {
            throw new Error(
                t(
                    "auth.twoFactorNotConfigured",
                    "2FA is required but no verified TOTP factor is configured"
                )
            );
        }

        setMfaFactorId(verifiedFactor.id);
        setMfaCode("");
        setMfaRecoveryCode("");
        setUseRecoveryCode(false);
        setMfaForPasswordReset(false);
        changeMode("mfa");
        setError(null);
        setSuccess(
            t(
                "auth.twoFactorCodeRequired",
                "Two-factor code required. Enter your authenticator code."
            )
        );

        return true;
    };

    const signInWithPasskey = async () => {
        if (!passkeySignInEnabled) return;
        if (typeof window.PublicKeyCredential === "undefined") {
            setError(t("auth.webAuthnUnavailable", "Passkeys and security keys are not available in this browser."));
            return;
        }
        if (!captchaSiteKey || !captchaToken) {
            setError(
                t(
                    "auth.captchaRequired",
                    "Complete the CAPTCHA verification before continuing."
                )
            );
            return;
        }

        setLoading(true);
        setError(null);
        setSuccess(null);
        try {
            const { error: passkeyError } = await supabase.auth.signInWithPasskey({
                options: { captchaToken },
            });
            if (passkeyError) throw passkeyError;

            if (argon2idAuthEnabled) {
                const {
                    data: { user },
                    error: userError,
                } = await supabase.auth.getUser();
                if (
                    userError ||
                    !user?.identities?.some(
                        (identity) => identity.provider === "keycloak"
                    )
                ) {
                    throw new Error(
                        t(
                            "auth.argon2idProviderRequired",
                            "Sign in with the configured company identity provider."
                        )
                    );
                }
            }
            const mfaRequired = await startMfaIfRequired();
            if (!mfaRequired) {
                await supabase.auth.signOut({ scope: "local" });
                throw new Error(
                    t(
                        "auth.passkeyTotpRequired",
                        "Passkey sign-in requires a verified authenticator app as the second factor."
                    )
                );
            }
        } catch (error) {
            await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
            setError(
                getUserFacingErrorMessage(
                    error,
                    t("auth.passkeySignInFailed", "Could not sign in with a passkey.")
                )
            );
        } finally {
            setLoading(false);
        }
    };

    const finishLogin = useCallback(async () => {
        const {
            data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
            return;
        }

        if (user.user_metadata?.onboarding_completed) {
            router.replace(nextPath || "/dashboard");
        } else {
            const onboardingTarget = nextPath
                ? `/onboarding?next=${encodeURIComponent(nextPath)}`
                : "/onboarding";

            router.replace(onboardingTarget);
        }
    }, [nextPath, router]);

    useEffect(() => {
        if (
            !argon2idAuthEnabled ||
            searchParams.get("mode") !== "mfa"
        ) {
            return;
        }

        let cancelled = false;
        const initializeOAuthMfa = async () => {
            setLoading(true);
            setError(null);
            try {
                const {
                    data: { user },
                    error: userError,
                } = await supabase.auth.getUser();
                if (userError || !user) {
                    throw new Error(
                        userError?.message ||
                            t("auth.authenticationFailed", "Authentication failed")
                    );
                }

                const mfaApi = getMfaApi();
                if (!mfaApi?.getAuthenticatorAssuranceLevel || !mfaApi.listFactors) {
                    throw new Error(
                        t("auth.mfaUnavailable", "MFA challenge is not available")
                    );
                }

                const { data: aalData, error: aalError } =
                    await mfaApi.getAuthenticatorAssuranceLevel();
                if (aalError) throw new Error(aalError.message);
                if (aalData?.currentLevel === "aal2") {
                    await finishLogin();
                    return;
                }
                if (aalData?.nextLevel !== "aal2") {
                    await finishLogin();
                    return;
                }

                const { data: factorsData, error: factorsError } =
                    await mfaApi.listFactors();
                if (factorsError) throw new Error(factorsError.message);
                const verifiedFactor = (factorsData?.totp || []).find(
                    (factor) => factor.status === "verified"
                );
                if (!verifiedFactor?.id) {
                    throw new Error(
                        t(
                            "auth.twoFactorNotConfigured",
                            "2FA is required but no verified TOTP factor is configured"
                        )
                    );
                }

                if (cancelled) return;
                setMfaFactorId(verifiedFactor.id);
                setMfaCode("");
                setMfaRecoveryCode("");
                setUseRecoveryCode(false);
                setMfaForPasswordReset(false);
                changeMode("mfa");
                setSuccess(
                    t(
                        "auth.twoFactorCodeRequired",
                        "Two-factor code required. Enter your authenticator code."
                    )
                );
            } catch (error) {
                await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
                if (cancelled) return;
                changeMode("login");
                setError(
                    getUserFacingErrorMessage(
                        error,
                        t("auth.mfaStatusFailed", "Could not determine two-factor authentication status")
                    )
                );
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        void initializeOAuthMfa();
        return () => {
            cancelled = true;
        };
    }, [argon2idAuthEnabled, changeMode, finishLogin, searchParams, t]);

    const submit = async () => {
        setLoading(true);
        setError(null);
        setSuccess(null);
        let captchaAttempted = false;

        try {
            if (
                !canUseManagedPasswordAuth(argon2idAuthEnabled) &&
                mode !== "mfa"
            ) {
                throw new Error(
                    t(
                        "auth.argon2idProviderOnly",
                        "Manage your password through your company identity provider."
                    )
                );
            }

            const captchaRequired =
                mode === "login" ||
                mode === "signup" ||
                mode === "forgot" ||
                mode === "magic";

            if (captchaRequired && !captchaSiteKey) {
                throw new Error(
                    t(
                        "auth.captchaNotConfigured",
                        "CAPTCHA is not configured for this deployment."
                    )
                );
            }

            if (captchaRequired && !captchaToken) {
                throw new Error(
                    t(
                        "auth.captchaRequired",
                        "Complete the CAPTCHA verification before continuing."
                    )
                );
            }

            if (mode === "login") {
                captchaAttempted = true;
                const { error } = await supabase.auth.signInWithPassword({
                    email: email.trim(),
                    password,
                    options: {
                        captchaToken: captchaToken || undefined,
                    },
                });

                if (error) {
                    throw error;
                }

                /*
                 * Password authentication succeeded.
                 *
                 * IMPORTANT:
                 * The Supabase session now exists, but this does NOT
                 * mean the user has completed MFA.
                 *
                 * If a verified MFA factor exists, stop here and
                 * require the second factor.
                 */
                const mfaRequired = await startMfaIfRequired();

                if (mfaRequired) {
                    setLoading(false);
                    return;
                }

                await finishLogin();
                return;
            }

            if (mode === "forgot") {
                const resetUrl = new URL(
                    "/auth/callback",
                    window.location.origin
                );
                resetUrl.searchParams.set("next", "/login?mode=reset");

                captchaAttempted = true;
                const { error } =
                    await supabase.auth.resetPasswordForEmail(email.trim(), {
                        redirectTo: resetUrl.toString(),
                        captchaToken: captchaToken || undefined,
                    });

                if (error) {
                    throw error;
                }

                setSuccess(
                    t(
                        "auth.passwordResetSent",
                        "Password reset link sent. Check your inbox."
                    )
                );

                changeMode("login");
                return;
            }

            if (mode === "reset") {
                const mfaApi = getMfaApi();
                const { data: aalData, error: aalError } =
                    await mfaApi?.getAuthenticatorAssuranceLevel?.() || {
                        data: null,
                        error: null,
                    };

                if (aalError) {
                    throw new Error(
                        aalError.message ||
                            t(
                                "auth.mfaStatusFailed",
                                "Could not determine two-factor authentication status"
                            )
                    );
                }
                if (
                    aalData?.nextLevel === "aal2" &&
                    aalData.currentLevel !== "aal2"
                ) {
                    throw new Error(
                        t(
                            "auth.twoFactorCodeRequired",
                            "Two-factor code required. Enter your authenticator code."
                        )
                    );
                }

                if (password.length < 8) {
                    throw new Error(
                        t(
                            "auth.passwordMinLength",
                            "Password must be at least 8 characters long"
                        )
                    );
                }

                if (exceedsManagedPasswordByteLimit(password)) {
                    throw new Error(
                        t(
                            "auth.passwordMaxBytes",
                            "Password must not exceed 72 UTF-8 bytes"
                        )
                    );
                }

                if (password !== passwordConfirm) {
                    throw new Error(
                        t(
                            "auth.passwordsMismatch",
                            "Passwords do not match"
                        )
                    );
                }

                const result = await changePasswordAndRevokeSessions(supabase.auth, password);
                if (result.status === "update-failed") throw result.error;

                if (result.status === "revocation-failed") {
                    changeMode("login");
                    setPassword("");
                    setPasswordConfirm("");
                    setError(translateText("Password updated, but other sessions could not be signed out. Sign in and sign out of all sessions in Settings."));
                    return;
                }

                setSuccess(
                    t(
                        "auth.passwordUpdated",
                        "Password updated successfully. You can now sign in."
                    )
                );

                changeMode("login");
                setPassword("");
                setPasswordConfirm("");
                return;
            }

            if (mode === "signup") {
                if (exceedsManagedPasswordByteLimit(password)) {
                    throw new Error(
                        t(
                            "auth.passwordMaxBytes",
                            "Password must not exceed 72 UTF-8 bytes"
                        )
                    );
                }

                captchaAttempted = true;
                const { data, error } = await supabase.auth.signUp({
                    email: email.trim(),
                    password,
                    options: {
                        emailRedirectTo: getAuthRedirectPath(),
                        captchaToken: captchaToken || undefined,
                        data: {
                            name: fullName.trim(),
                            username: username.trim().toLowerCase(),
                            language,
                        },
                    },
                });

                if (error) {
                    throw error;
                }

                setPassword("");
                setFullName("");
                setUsername("");

                if (data.session) {
                    await finishLogin();
                    return;
                }

                setSuccess(
                    t(
                        "auth.accountCreated",
                        "Account created. Confirm your email, then sign in."
                    )
                );

                setFullName("");
                setUsername("");
                return;
            }

            if (mode === "mfa") {
                if (mfaForPasswordReset && useRecoveryCode) {
                    throw new Error(
                        t(
                            "auth.authenticatorRequiredForPasswordReset",
                            "Use your authenticator app to verify this password reset."
                        )
                    );
                }

                if (useRecoveryCode) {
                    if (!mfaRecoveryCode.trim()) {
                        throw new Error(
                            t(
                                "auth.recoveryCodeRequired",
                                "Recovery code is required"
                            )
                        );
                    }

                    const {
                        data: { session },
                    } = await supabase.auth.getSession();

                    const response = await fetch(
                        "/api/security/recovery-codes/verify",
                        {
                            method: "POST",
                            headers: {
                                "Content-Type": "application/json",
                                ...(session?.access_token
                                    ? {
                                          Authorization: `Bearer ${session.access_token}`,
                                      }
                                    : {}),
                            },
                            body: JSON.stringify({
                                code: mfaRecoveryCode.trim(),
                            }),
                        }
                    );

                    if (!response.ok) {
                        throw new Error(
                            t(
                                "auth.invalidRecoveryCode",
                                "Invalid recovery code"
                            )
                        );
                    }

                    setMfaRecoveryCode("");
                } else {
                    if (!mfaFactorId) {
                        throw new Error(
                            t(
                                "auth.noMfaFactor",
                                "No MFA factor selected"
                            )
                        );
                    }

                    if (!mfaCode.trim()) {
                        throw new Error(
                            t(
                                "auth.authCodeRequired",
                                "Authentication code is required"
                            )
                        );
                    }

                    const mfaApi = getMfaApi();

                    if (!mfaApi?.challengeAndVerify) {
                        throw new Error(
                            t(
                                "auth.mfaUnavailable",
                                "MFA challenge is not available"
                            )
                        );
                    }

                    const { error } = await mfaApi.challengeAndVerify({
                        factorId: mfaFactorId,
                        code: mfaCode.trim(),
                    });

                    if (error) {
                        throw error;
                    }

                    setMfaCode("");

                    /*
                     * Verify that the session actually reached AAL2
                     * before allowing navigation to the application.
                     */
                    const { data: aalData } =
                        await mfaApi.getAuthenticatorAssuranceLevel?.() || {
                            data: null,
                        };

                    if (aalData?.currentLevel !== "aal2") {
                        throw new Error(
                            t(
                                "auth.mfaVerificationIncomplete",
                                "Two-factor authentication could not be completed"
                            )
                        );
                    }
                }

                if (mfaForPasswordReset) {
                    setMfaForPasswordReset(false);
                    changeMode("reset");
                    setSuccess(
                        t(
                            "auth.recoveryVerified",
                            "Two-factor authentication verified. Set your new password."
                        )
                    );
                    return;
                }

                /*
                 * Recovery-code verification also completes the
                 * second authentication step through our API.
                 */
                await finishLogin();
                return;
            }
        } catch (err) {
            const message =
                err instanceof Error ? err.message : "";
            const isConnectionError =
                /failed to fetch|fetch failed|network|timed out|timeout|temporarily unavailable|service unavailable/i.test(
                    message
                );

            setError(
                isConnectionError
                    ? getUserFacingErrorMessage(
                          err,
                          t(
                              "auth.connectionFailed",
                              "Could not connect. Please check your connection and try again."
                          )
                      )
                    : message ||
                          t(
                              "auth.authenticationFailed",
                              "Authentication failed"
                          )
            );
        } finally {
            setLoading(false);
            if (captchaAttempted) {
                setCaptchaToken(null);
                setCaptchaResetKey((value) => value + 1);
            }
        }
    };

    return (
        <div className="flex min-h-screen flex-col bg-background text-foreground">
            <div className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6">
            <div className="w-full max-w-md rounded-3xl border border-border-subtle bg-surface-1 p-6 shadow-[0_0_0_1px_color-mix(in_oklab,var(--foreground)_8%,transparent)] sm:p-8">
                <Logo size={40} className="mb-5" wordmarkClassName="text-xl font-semibold tracking-tight" />

                <h1 className="mt-3 text-3xl font-semibold">
                    {mode === "login" && argon2idAuthEnabled
                        ? t("auth.argon2idLoginTitle", "Sign in securely")
                        : mode === "login"
                        ? t("auth.welcomeBack", "Welcome back")
                        : mode === "signup"
                          ? t(
                                "auth.createWorkspace",
                                "Create your workspace"
                            )
                          : mode === "magic"
                            ? t(
                                  "auth.magicLink",
                                  "Sign in with magic link"
                              )
                            : mode === "mfa"
                              ? t(
                                    "auth.twoFactor",
                                    "Two-factor authentication"
                                )
                              : mode === "forgot"
                                ? t(
                                      "auth.resetPassword",
                                      "Reset your password"
                                  )
                                : t(
                                      "auth.setPassword",
                                      "Set a new password"
                                  )}
                </h1>

                <p className="mt-3 text-sm leading-7 text-foreground/65">
                    {mode === "login" && argon2idAuthEnabled
                        ? t(
                              "auth.argon2idLoginDescription",
                              "Continue with your company identity provider."
                          )
                        : mode === "login"
                        ? t(
                              "auth.subtitleLogin",
                              "Sign in to continue with your CRM workspace."
                          )
                        : mode === "signup"
                          ? t(
                                "auth.subtitleSignUp",
                                "Create an account and we'll guide you through your first setup."
                            )
                          : mode === "magic"
                            ? t(
                                  "auth.subtitleMagic",
                                  "Enter your email and we'll send a one-click secure sign-in link."
                              )
                            : mode === "mfa"
                              ? t(
                                    "auth.subtitleMfa",
                                    "Enter the 6-digit code from your authenticator app to continue."
                                )
                              : mode === "forgot"
                                ? t(
                                      "auth.subtitleForgot",
                                      "Enter your email and we'll send you a recovery link."
                                  )
                                : t(
                                      "auth.subtitleReset",
                                      "Choose a strong new password for your account."
                                  )}
                </p>

                {mode === "login" ? (
                    <div className="mt-6 space-y-2">
                        {argon2idAuthEnabled ? (
                            <button
                                type="button"
                                onClick={() => void startOAuth("keycloak")}
                                disabled={loading}
                                className="w-full rounded-2xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-sm font-semibold text-cyan-300 transition hover:bg-cyan-500/20 disabled:opacity-60"
                            >
                                {t(
                                    "auth.continueWithKeycloak",
                                    "Continue with your company account"
                                )}
                            </button>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    onClick={() => void startOAuth("google")}
                                    disabled={loading}
                                    className="w-full rounded-2xl border border-border-subtle bg-surface-2 px-4 py-3 text-sm font-medium text-foreground transition hover:bg-foreground/5 disabled:opacity-60"
                                >
                                    {t("auth.continueWithGoogle", "Continue with Google")}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => void startOAuth("azure")}
                                    disabled={loading}
                                    className="w-full rounded-2xl border border-border-subtle bg-surface-2 px-4 py-3 text-sm font-medium text-foreground transition hover:bg-foreground/5 disabled:opacity-60"
                                >
                                    {t("auth.continueWithMicrosoft", "Continue with Microsoft")}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => {
                                        changeMode("magic");
                                        setError(null);
                                        setSuccess(null);
                                    }}
                                    className="w-full rounded-2xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-sm font-medium text-cyan-300 transition hover:bg-cyan-500/20"
                                >
                                    {t("auth.continueWithMagicLink", "Continue with Magic Link")}
                                </button>
                            </>
                        )}
                    </div>
                ) : null}

                {argon2idAuthEnabled && passkeySignInEnabled && mode === "login" ? (
                    <HCaptchaWidget
                        language={language}
                        onToken={setCaptchaToken}
                        resetKey={captchaResetKey}
                    />
                ) : null}

                {!argon2idAuthEnabled && mode !== "reset" && mode !== "mfa" ? (
                    <div className="mt-6 flex rounded-2xl border border-border-subtle bg-surface-2/70 p-1">
                        <button
                            type="button"
                            onClick={() => {
                                changeMode("login");
                                setError(null);
                                setSuccess(null);
                            }}
                            className={`flex-1 rounded-xl px-3 py-2 text-sm font-medium transition ${
                                mode === "login"
                                    ? "bg-foreground text-background"
                                    : "text-foreground/65"
                            }`}
                        >
                            {t("auth.login", "Login")}
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                changeMode("signup");
                                setError(null);
                                setSuccess(null);
                            }}
                            className={`flex-1 rounded-xl px-3 py-2 text-sm font-medium transition ${
                                mode === "signup"
                                    ? "bg-foreground text-background"
                                    : "text-foreground/65"
                            }`}
                        >
                            {t("auth.signUp", "Sign up")}
                        </button>
                    </div>
                ) : null}

                {(!argon2idAuthEnabled || mode === "mfa") ? (
                <div className="mt-6 space-y-3">
                    {mode === "signup" ? (
                        <>
                            <input
                                value={fullName}
                                onChange={(event) =>
                                    setFullName(event.target.value)
                                }
                                placeholder={t(
                                    "auth.fullName",
                                    "Full name"
                                )}
                                className="w-full rounded-2xl border border-border-subtle bg-surface-2 px-4 py-3 text-foreground outline-none transition focus:border-cyan-400/50"
                            />

                            <input
                                value={username}
                                onChange={(event) =>
                                    setUsername(event.target.value)
                                }
                                placeholder={t(
                                    "auth.username",
                                    "Username"
                                )}
                                className="w-full rounded-2xl border border-border-subtle bg-surface-2 px-4 py-3 text-foreground outline-none transition focus:border-cyan-400/50"
                            />
                        </>
                    ) : null}

                    {mode === "login" ||
                    mode === "signup" ||
                    mode === "forgot" ||
                    mode === "magic" ? (
                        <HCaptchaWidget
                            language={language}
                            onToken={setCaptchaToken}
                            resetKey={captchaResetKey}
                        />
                    ) : null}

                    {mode !== "mfa" ? (
                        <input
                            value={email}
                            onChange={(event) =>
                                setEmail(event.target.value)
                            }
                            placeholder={t("auth.email", "Email")}
                            className="w-full rounded-2xl border border-border-subtle bg-surface-2 px-4 py-3 text-foreground outline-none transition focus:border-cyan-400/50"
                        />
                    ) : null}

                    {mode !== "forgot" &&
                    mode !== "magic" &&
                    mode !== "mfa" ? (
                        <input
                            type="password"
                            maxLength={72}
                            value={password}
                            onChange={(event) =>
                                setPassword(event.target.value)
                            }
                            placeholder={t(
                                "auth.password",
                                "Password"
                            )}
                            className="w-full rounded-2xl border border-border-subtle bg-surface-2 px-4 py-3 text-foreground outline-none transition focus:border-cyan-400/50"
                        />
                    ) : null}

                    {mode === "reset" ? (
                        <input
                            type="password"
                            maxLength={72}
                            value={passwordConfirm}
                            onChange={(event) =>
                                setPasswordConfirm(event.target.value)
                            }
                            placeholder={t(
                                "auth.confirmPassword",
                                "Confirm new password"
                            )}
                            className="w-full rounded-2xl border border-border-subtle bg-surface-2 px-4 py-3 text-foreground outline-none transition focus:border-cyan-400/50"
                        />
                    ) : null}

                    {mode === "mfa" ? (
                        <>
                            <input
                                value={
                                    useRecoveryCode
                                        ? mfaRecoveryCode
                                        : mfaCode
                                }
                                onChange={(event) => {
                                    if (useRecoveryCode) {
                                        setMfaRecoveryCode(
                                            event.target.value
                                        );
                                        return;
                                    }

                                    setMfaCode(
                                        event.target.value
                                    );
                                }}
                                placeholder={
                                    useRecoveryCode
                                        ? t(
                                              "auth.recoveryCode",
                                              "Enter recovery code"
                                          )
                                        : t(
                                              "auth.enterCode",
                                              "Enter 6-digit code"
                                          )
                                }
                                className="w-full rounded-2xl border border-border-subtle bg-surface-2 px-4 py-3 text-foreground outline-none transition focus:border-cyan-400/50"
                            />

                            {!mfaForPasswordReset ? (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setUseRecoveryCode(
                                            (current) => !current
                                        );
                                        setError(null);
                                        setSuccess(null);
                                    }}
                                    className="text-left text-sm text-cyan-300 transition hover:text-cyan-200"
                                >
                                    {useRecoveryCode
                                        ? t(
                                              "auth.useAuthenticatorInstead",
                                              "Use authenticator code instead"
                                          )
                                        : t(
                                              "auth.useRecoveryInstead",
                                              "Use recovery code instead"
                                          )}
                                </button>
                            ) : null}
                        </>
                    ) : null}
                </div>
                ) : null}

                {error ? (
                    <div className="mt-4 rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                        {translateText(t(error, error), language)}
                    </div>
                ) : null}

                {success ? (
                    <div className="mt-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                        {success}
                    </div>
                ) : null}

                {(!argon2idAuthEnabled || mode === "mfa") ? <button
                    type="button"
                    onClick={() => {
                        if (mode === "magic") {
                            void sendMagicLink();
                            return;
                        }

                        void submit();
                    }}
                    disabled={loading}
                    className="mt-6 w-full rounded-2xl bg-foreground px-4 py-3 font-semibold text-background transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {loading
                        ? t("auth.working", "Working...")
                        : mode === "login"
                          ? t("auth.login", "Login")
                          : mode === "signup"
                            ? t(
                                  "auth.createAccount",
                                  "Create account"
                              )
                            : mode === "forgot"
                              ? t(
                                    "auth.sendReset",
                                    "Send reset link"
                                )
                              : mode === "magic"
                                ? t(
                                      "auth.sendMagicLink",
                                      "Send magic link"
                                  )
                                : mode === "mfa"
                                  ? t(
                                        "auth.verifyCode",
                                        "Verify code"
                                    )
                                  : t(
                                        "auth.updatePassword",
                                        "Update password"
                                    )}
                </button> : null}

                <div className="mt-4 flex items-center justify-between text-sm">
                    {!argon2idAuthEnabled ? <button
                        type="button"
                        onClick={() => {
                            if (mode === "magic") {
                                changeMode("login");
                                setError(null);
                                setSuccess(null);
                                return;
                            }

                            if (mode === "mfa") {
                                changeMode("login");
                                setMfaCode("");
                                setMfaFactorId(null);
                                setMfaRecoveryCode("");
                                setUseRecoveryCode(false);
                                setError(null);
                                setSuccess(null);
                                return;
                            }

                            changeMode(
                                mode === "forgot"
                                    ? "login"
                                    : "forgot"
                            );
                            setError(null);
                            setSuccess(null);
                        }}
                        className="text-cyan-300 transition hover:text-cyan-200"
                    >
                        {mode === "forgot" ||
                        mode === "magic" ||
                        mode === "mfa"
                            ? t(
                                  "auth.backToLogin",
                                  "Back to login"
                              )
                            : t(
                                  "auth.forgotPassword",
                                  "Forgot password?"
                              )}
                    </button> : null}

                    {mode === "reset" ? (
                        <button
                            type="button"
                            onClick={() => {
                                changeMode("login");
                                setError(null);
                                setSuccess(null);
                            }}
                            className="text-foreground/65 transition hover:text-foreground"
                        >
                            {t(
                                "auth.cancelReset",
                                "Cancel reset"
                            )}
                        </button>
                    ) : null}

                    {mode === "login" && passkeySignInEnabled ? (
                        <button
                            type="button"
                            onClick={() => void signInWithPasskey()}
                            disabled={loading || typeof window === "undefined" || typeof window.PublicKeyCredential === "undefined"}
                            className="w-full rounded-2xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 font-semibold text-cyan-300 transition hover:bg-cyan-500/15 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {t("auth.signInWithPasskey", "Sign in with a passkey")}
                        </button>
                    ) : null}
                </div>
            </div>
            </div>
            <SiteFooter />
        </div>
    );
}
