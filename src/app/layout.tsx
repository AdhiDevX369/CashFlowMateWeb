import type { Metadata } from "next";
import "./globals.css";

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
  if (meta && (saved === "light" || saved === "dark")) {
    meta.content = saved;
  }
} catch (_) {}
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: foucPreventionScript }} />
      </head>
      <body className="antialiased selection:bg-emerald-600/20">
        <a href="#main-content" className="skip-link visually-hidden">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
