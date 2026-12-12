import type { Metadata } from "next";
import LogoutConfirmation from "@/components/auth/LogoutConfirmation";
import ToastProvider from "@/components/ui/ToastProvider";
import { PermissionsProvider } from "@/components/test-series/PermissionsProvider";
import { AccountProvider } from "@/components/auth/AccountProvider";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TutorNear – Find the Best Tutors Near You",
  description:
    "Connect with trusted, verified tutors near you for every subject.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <PermissionsProvider>
          <AccountProvider>{children}</AccountProvider>
        </PermissionsProvider>
        <LogoutConfirmation />
        <ToastProvider />
      </body>
    </html>
  );
}
