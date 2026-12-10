import type { Metadata } from "next";
import { Overpass, Overpass_Mono } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { appearance } from "@/lib/clerk-appearance";
import { HOME, SIGN_IN, SIGN_UP, WELCOME } from "@/lib/clerk-urls";
import { wording } from "@/lib/clerk-wording";
import "./globals.css";

const overpass = Overpass({ variable: "--font-overpass", subsets: ["latin"] });
const overpassMono = Overpass_Mono({ variable: "--font-overpass-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Lobby", template: "%s · Lobby" },
  description: "A team file drive with a front desk for AI agents.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${overpass.variable} ${overpassMono.variable}`}>
      <body>
        {/* Inside <body>, as Clerk asks for Next.js Cache Components. */}
        <ClerkProvider
          appearance={appearance}
          localization={wording}
          signInUrl={SIGN_IN}
          signUpUrl={SIGN_UP}
          signInFallbackRedirectUrl={HOME}
          signUpFallbackRedirectUrl={HOME}
          afterSignOutUrl="/"
          taskUrls={{ "choose-organization": WELCOME }}
        >
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
