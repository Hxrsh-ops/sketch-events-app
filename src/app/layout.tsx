import type { Metadata, Viewport } from "next";
import { Manrope, Inter } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { NavigationProvider } from "@/components/layout/navigation-progress";
import { PwaRegistrar } from "@/components/pwa/pwa-registrar";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#FFD600",
};

export const metadata: Metadata = {
  title: "SketchHUB — Event Operations Platform",
  description: "One calm, dependable workspace to publish events, manage registrations, coordinate attendance, and issue certificates.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SketchHUB",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

const THEME_INITIALIZER_SCRIPT = `
  (function() {
    try {
      var theme = localStorage.getItem('sketch-theme-v2') || 'light';
      var isDark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      if (isDark) {
        document.documentElement.classList.add('dark');
        document.documentElement.style.colorScheme = 'dark';
      } else {
        document.documentElement.classList.remove('dark');
        document.documentElement.style.colorScheme = 'light';
      }
    } catch(e) {}
  })();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${manrope.variable} ${inter.variable}`}>
      <head>
        <script
          id="sketch-theme-initializer"
          dangerouslySetInnerHTML={{
            __html: THEME_INITIALIZER_SCRIPT,
          }}
        />
      </head>
      <body className="font-sans min-h-screen bg-[#FFF9EF] text-[#172033] selection:bg-[#FFD600] selection:text-[#172033] antialiased transition-colors duration-200">
        <PwaRegistrar />
        <ThemeProvider>
          <NavigationProvider>{children}</NavigationProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
