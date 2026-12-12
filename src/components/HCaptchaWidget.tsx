"use client";

import { useEffect, useRef, useState } from "react";
import type { AppLanguage } from "@/lib/i18n";

type HCaptchaApi = {
    render: (
        container: HTMLElement,
        options: {
            sitekey: string;
            hl: AppLanguage;
            callback: (token: string) => void;
            "expired-callback": () => void;
            "error-callback": (code: string) => void;
        }
    ) => number;
    reset: (widgetId?: number) => void;
};

declare global {
    interface Window {
        hcaptcha?: HCaptchaApi;
        __closeflowHcaptchaOnLoad?: () => void;
    }
}

type HCaptchaWidgetProps = {
    language: AppLanguage;
    onToken: (token: string | null) => void;
    resetKey: number;
};

const scriptId = "hcaptcha-api";
const siteKey = process.env.NEXT_PUBLIC_CAPTCHA_SITE_KEY?.trim() || "";

const messages: Record<AppLanguage, Record<string, string>> = {
    en: {
        "network-error":
            "hCaptcha could not reach its service. Check your network, VPN, or browser content blockers and retry.",
        "invalid-data":
            "hCaptcha rejected its configuration. Check the sitekey and allowed hostnames.",
        "challenge-error":
            "hCaptcha could not initialize the challenge. Retry and check the site configuration if it continues.",
        "rate-limited":
            "hCaptcha temporarily rate-limited requests. Wait briefly, then retry.",
        "internal-error":
            "hCaptcha encountered an internal error. Retry or check its service status.",
        "script-error":
            "The hCaptcha script could not load. Check your network or browser content blockers.",
        expired: "The hCaptcha verification expired. Please complete it again.",
        fallback: "hCaptcha encountered an error. Retry and check your network connection.",
        initialize: "hCaptcha could not initialize the challenge. Reload the page and retry.",
        notConfigured: "CAPTCHA is not configured for this deployment.",
        label: "CAPTCHA verification",
    },
    de: {
        "network-error":
            "hCaptcha konnte den Dienst nicht erreichen. Prüfe deine Netzwerkverbindung, VPN-Einstellungen oder Browser-Blocker und versuche es erneut.",
        "invalid-data":
            "hCaptcha hat die Konfiguration abgelehnt. Prüfe den Sitekey und die zugelassenen Hostnamen.",
        "challenge-error":
            "hCaptcha konnte die Sicherheitsprüfung nicht starten. Versuche es erneut und prüfe bei wiederholtem Fehler die hCaptcha-Konfiguration.",
        "rate-limited":
            "hCaptcha begrenzt Anfragen vorübergehend. Warte kurz und versuche es erneut.",
        "internal-error":
            "Bei hCaptcha ist ein interner Fehler aufgetreten. Versuche es erneut oder prüfe den Dienststatus.",
        "script-error":
            "Das hCaptcha-Skript konnte nicht geladen werden. Prüfe die Netzwerkverbindung und Browser-Blocker.",
        expired: "Die hCaptcha-Prüfung ist abgelaufen. Bitte löse sie erneut.",
        fallback: "Bei hCaptcha ist ein Fehler aufgetreten. Prüfe die Verbindung und versuche es erneut.",
        initialize: "hCaptcha konnte die Prüfung nicht starten. Lade die Seite neu und versuche es erneut.",
        notConfigured: "CAPTCHA ist für diese Bereitstellung nicht konfiguriert.",
        label: "CAPTCHA-Verifizierung",
    },
};

export default function HCaptchaWidget({
    language,
    onToken,
    resetKey,
}: HCaptchaWidgetProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const widgetIdRef = useRef<number | null>(null);
    const renderAttemptedRef = useRef(false);
    const onTokenRef = useRef(onToken);
    const initialLanguageRef = useRef(language);
    const languageRef = useRef(language);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    useEffect(() => {
        onTokenRef.current = onToken;
    }, [onToken]);

    useEffect(() => {
        languageRef.current = language;
    }, [language]);

    useEffect(() => {
        if (!siteKey || !containerRef.current) {
            onTokenRef.current(null);
            return;
        }

        let cancelled = false;

        const renderWidget = () => {
            if (
                cancelled ||
                renderAttemptedRef.current ||
                widgetIdRef.current !== null ||
                !containerRef.current ||
                !window.hcaptcha
            ) {
                return;
            }

            renderAttemptedRef.current = true;
            try {
                widgetIdRef.current = window.hcaptcha.render(
                    containerRef.current,
                    {
                        sitekey: siteKey,
                        hl: initialLanguageRef.current,
                        callback: (token) => {
                            setErrorMessage(null);
                            onTokenRef.current(token);
                        },
                        "expired-callback": () => {
                            onTokenRef.current(null);
                            setErrorMessage(messages[languageRef.current].expired);
                        },
                        "error-callback": (code) => {
                            onTokenRef.current(null);
                            setErrorMessage(
                                messages[languageRef.current][code] ??
                                    messages[languageRef.current].fallback,
                            );
                        },
                    }
                );
            } catch (error) {
                onTokenRef.current(null);
                console.error("hCaptcha widget failed to render.", error);
                setErrorMessage(messages[languageRef.current].initialize);
            }
        };

        const existingScript = document.getElementById(scriptId);
        if (window.hcaptcha) {
            renderWidget();
        } else {
            window.__closeflowHcaptchaOnLoad = renderWidget;

            if (!existingScript) {
                const script = document.createElement("script");
                script.id = scriptId;
                script.src =
                    "https://js.hcaptcha.com/1/api.js?onload=__closeflowHcaptchaOnLoad&render=explicit";
                script.async = true;
                script.defer = true;
                script.addEventListener(
                    "error",
                    () => {
                        if (!cancelled) {
                            setErrorMessage(messages[languageRef.current]["script-error"]);
                        }
                    },
                    { once: true }
                );
                document.head.appendChild(script);
            }
        }

        return () => {
            cancelled = true;
            delete window.__closeflowHcaptchaOnLoad;
            if (
                widgetIdRef.current !== null &&
                window.hcaptcha
            ) {
                window.hcaptcha.reset(widgetIdRef.current);
            }
        };
    }, []);

    useEffect(() => {
        if (
            resetKey > 0 &&
            widgetIdRef.current !== null &&
            window.hcaptcha
        ) {
            window.hcaptcha.reset(widgetIdRef.current);
            onTokenRef.current(null);
        }
    }, [resetKey]);

    if (!siteKey) {
        return (
            <p className="text-sm text-rose-300">
                {messages[language].notConfigured}
            </p>
        );
    }

    return (
        <div className="space-y-2" aria-label={messages[language].label}>
            <div ref={containerRef} />
            {errorMessage ? (
                <p className="text-sm text-rose-300">
                    {errorMessage}
                </p>
            ) : null}
        </div>
    );
}
