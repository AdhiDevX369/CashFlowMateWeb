import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    (
      process.env.NEXT_PUBLIC_APP_URL ||
      "https://cashflownate.adithyabandara.com"
    ).replace(/\/+$/, "")
  ),
  title: {
    default: "CashFlowMate — Smart Personal Finance & Ethical AI Advisor",
    template: "%s | CashFlowMate",
  },
  description:
    "Dynamic personal finance tracker, budget manager, vector PDF reporting, and ethical Small-RAG assistant built with Next.js, Supabase PostgreSQL (pgvector), and OpenRouter.",
  icons: {
    icon: "/brand/favicon.png",
  },
};

const foucPreventionScript = `
try {
  var saved = localStorage.getItem("color-scheme");
  var meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.content = saved === "dark" || saved === "light" ? saved : "light";
  }
} catch (_) {}
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={plusJakarta.variable} suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light" />
        <script dangerouslySetInnerHTML={{ __html: foucPreventionScript }} />
      </head>
      <body className="antialiased font-sans">
        <a href="#main-content" className="skip-link visually-hidden">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
