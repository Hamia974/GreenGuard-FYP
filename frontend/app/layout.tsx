import type { Metadata } from "next";
import {
  DM_Sans,
  Hanken_Grotesk,
  Instrument_Serif,
  Inter,
  JetBrains_Mono,
  Newsreader,
  Noto_Nastaliq_Urdu,
  Plus_Jakarta_Sans,
  Sora,
} from "next/font/google";
import { getLocale, getMessages, getTranslations } from "next-intl/server";

import { getDirection } from "@/lib/i18n/config";
import { AppProviders } from "@/providers/app-providers";
import { I18nProvider } from "@/providers/i18n-provider";
import "./globals.css";

// AgriTech Intelligence type: Sora for headlines, DM Sans for the interface.
const sora = Sora({
  variable: "--font-sora",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});
const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

// The redesign's type (landing page so far). Not preloaded, so other pages
// don't download fonts they don't use yet.
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  preload: false,
});

// The landing page's vision statement.
const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  preload: false,
});

const hankenGrotesk = Hanken_Grotesk({
  variable: "--font-hanken-grotesk",
  subsets: ["latin"],
  preload: false,
});

// Only downloaded by browsers that actually render Urdu text (no preload).
// No generated fallback face: it would cover Latin characters too and stop
// English words/digits inside Urdu text from falling through to Inter.
const notoNastaliqUrdu = Noto_Nastaliq_Urdu({
  variable: "--font-urdu",
  subsets: ["arabic"],
  weight: ["400", "700"],
  preload: false,
  adjustFontFallback: false,
  fallback: [],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata");
  return {
    title: t("appTitle"),
    description: t("appDescription"),
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const messages = await getMessages();

  return (
    <html
      lang={locale}
      dir={getDirection(locale)}
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${inter.variable} ${jetbrainsMono.variable} ${notoNastaliqUrdu.variable} ${newsreader.variable} ${hankenGrotesk.variable} ${sora.variable} ${dmSans.variable} ${instrumentSerif.variable}`}
    >
      <body className="antialiased">
        <I18nProvider locale={locale} messages={messages}>
          <AppProviders>{children}</AppProviders>
        </I18nProvider>
      </body>
    </html>
  );
}
