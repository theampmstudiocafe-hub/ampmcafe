import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Cormorant_Garamond } from "next/font/google";
import { ToastProvider } from "@/components/ui/Toast";
import "./globals.css";

const fontSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const fontSerif = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "THE AM:PM STUDIO | Yoga Studio & Café • Koregaon Park, Pune",
  description:
    "From sunrise vinyasa to sunset sound baths, ceremonial matcha to evening nourishment. Welcome to THE AM:PM STUDIO in Koregaon Park, Pune.",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: "/brand/logo-dark.jpg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F4F1EA",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${fontSans.variable} ${fontSerif.variable}`}>
      <body className="min-h-dvh bg-background text-text font-sans antialiased selection:bg-primary selection:text-primary-foreground">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
