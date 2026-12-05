import "./globals.css";
import Script from "next/script";
import SessionRevocationMonitor from "./session-revocation-monitor";
import ScrollToTop from "./scroll-to-top";

export const metadata = {
  title: "Orbit — money, made more manageable",
  description:
    "A fresh take on everyday money tools. Meet Orbit, a fictional banking concept designed for calmer money days.",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <meta name="theme-color" content="#f6f7f0" suppressHydrationWarning />
        <Script
          id="orbit-browser-theme"
          strategy="beforeInteractive"
        >{`(() => {
          const theme = window.localStorage.getItem("orbit-theme") === "dark" ? "dark" : "light";
          const themeColor = theme === "dark" ? "#080d09" : "#f6f7f0";
          document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
            meta.content = themeColor;
          });
        })();`}</Script>
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <ScrollToTop />
        <SessionRevocationMonitor />
        {children}
      </body>
    </html>
  );
}
