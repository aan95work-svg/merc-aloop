
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "MercaLoop | Discover More. Sell Smarter.",
    template: "%s | MercaLoop",
  },
  description:
    "Discover products, explore a global marketplace and build your own reseller business with MercaLoop.",
  applicationName: "MercaLoop",
  keywords: [
    "MercaLoop",
    "online marketplace",
    "global shopping",
    "reseller marketplace",
    "online reseller business",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
