import { translateText } from "@/lib/i18n";
import type { Metadata } from "next";
import localFont from "next/font/local";
import { headers } from "next/headers";
import { AppPreferencesProvider, LocalizedContent } from "@/components/AppPreferencesProvider";
import ToastProvider from "@/components/ToastProvider";
import AppDialogProvider from "@/components/AppDialogProvider";
import CookieNotice from "@/components/CookieNotice";
import "./globals.css";

const manrope = localFont({
  src: "./fonts/Manrope.ttf",
  weight: "200 800",
  display: "swap",
  variable: "--font-geist-sans",
});

const spaceGrotesk = localFont({
  src: "./fonts/SpaceGrotesk.ttf",
  weight: "300 700",
  display: "swap",
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: translateText("CloseFlow | AI-powered CRM"),
  description: "A polished AI-powered CRM experience for modern revenue teams.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${spaceGrotesk.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: `
              (function () {
                try {
                  var theme = localStorage.getItem("closeflow_theme");

                  if (theme === "light" || theme === "dark") {
                    document.documentElement.setAttribute("data-theme", theme);
                  } else {
                    document.documentElement.setAttribute("data-theme", "dark");
                  }
                } catch (_) {
                  document.documentElement.setAttribute("data-theme", "dark");
                }
              })();
            `,
          }}
        />
      </head>

      <body className="min-h-full bg-background text-foreground">
        <AppPreferencesProvider>
          <AppDialogProvider>
            <ToastProvider />
            <LocalizedContent>
              {children}
              <CookieNotice />
            </LocalizedContent>
          </AppDialogProvider>
        </AppPreferencesProvider>
      </body>
    </html>
  );
}
