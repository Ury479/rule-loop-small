import { Analytics } from "@vercel/analytics/next";
import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { auth } from "@/lib/auth";
import { PaletteProvider } from "@/components/appearance-settings";
import { AppShell } from "@/components/app-shell";
import { FocusProvider } from "@/components/focus-provider";
import { AmbientProvider } from "@/components/focus-audio";
import { TranslatorProvider } from "@/components/page-translator";
import {
  RULELOOP_PALETTE_COOKIE,
  RULELOOP_PALETTES,
  THEME_COLOR_SCHEMES,
  parseRuleLoopPalette,
  themeColorMedia,
} from "@/lib/ruleloop-palette";
import "./globals.css";
import "./fonts.css";

export const metadata: Metadata = {
  title: { default: "RuleLoop", template: "%s · RuleLoop" },
  description: "把事件、复盘、规则与证据连成可持续改进的闭环。",
  generator: "v0.app",
  icons: { icon: "/icon.svg", apple: "/apple-icon.png" },
};

async function getPalette() {
  return parseRuleLoopPalette(
    (await cookies()).get(RULELOOP_PALETTE_COOKIE)?.value,
  );
}

export async function generateViewport(): Promise<Viewport> {
  const { themeColor, colorScheme } = RULELOOP_PALETTES[await getPalette()];
  return {
    themeColor: THEME_COLOR_SCHEMES.map((scheme) => ({
      media: themeColorMedia(scheme),
      color: themeColor[scheme],
    })),
    colorScheme,
    userScalable: true,
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [palette, session] = await Promise.all([
    getPalette(),
    auth.api.getSession({ headers: await headers() }),
  ]);
  return (
    <html
      lang="zh-CN"
      data-ruleloop-palette={palette}
      className="bg-background"
      suppressHydrationWarning
    >
      <body
        suppressHydrationWarning
        className="min-h-dvh bg-background font-sans text-foreground antialiased"
      >
        <TranslatorProvider>
          <PaletteProvider initialPalette={palette}>
            <FocusProvider key={session?.user.id ?? "anonymous"}>
              <AmbientProvider>
                <AppShell>{children}</AppShell>
              </AmbientProvider>
            </FocusProvider>
          </PaletteProvider>
        </TranslatorProvider>
        {process.env.ENABLE_ANALYTICS === "true" ? <Analytics /> : null}
      </body>
    </html>
  );
}
