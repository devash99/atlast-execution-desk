import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ATLAST Execution Desk",
  description: "Meeting-to-Execution System. Internship assignment prototype.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
