import type { Metadata } from "next";
import "@fontsource/anton/latin-400.css";
import "@fontsource/caveat/latin-700.css";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tempo — Run Club",
  description: "Start a run, choose a guided session and see your progress.",
  icons: { icon: "/tempo.png" },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
