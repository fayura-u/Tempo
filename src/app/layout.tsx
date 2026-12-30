import type { Metadata } from "next";
import Image from "next/image";
import "@fontsource/anton/latin-400.css";
import "@fontsource/caveat/latin-700.css";
import "@fontsource-variable/inter";
import "./globals.css";
import styles from "./splash.module.css";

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
      <body>
        <div className={styles.splash} data-tempo-splash="" aria-hidden="true">
          <div className={styles.panel}>
            <div className={styles.logo}>
              <Image
                src="/tempo.png"
                alt=""
                width={96}
                height={70}
                unoptimized
                preload
              />
              <span className={styles.word}>
                tempo<span>.</span>
              </span>
            </div>
          </div>
        </div>
        {children}
      </body>
    </html>
  );
}
