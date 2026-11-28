import type { Metadata, Viewport } from "next";
import { Rubik, Assistant, Frank_Ruhl_Libre } from "next/font/google";
import "./globals.css";

const rubik = Rubik({
  variable: "--font-rubik",
  subsets: ["hebrew", "latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
});

const assistant = Assistant({
  variable: "--font-assistant",
  subsets: ["hebrew", "latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
});

const frankRuhl = Frank_Ruhl_Libre({
  variable: "--font-serif-he",
  subsets: ["hebrew", "latin"],
  weight: ["400", "500", "700"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#B45309",
};

export const metadata: Metadata = {
  title: "סימנייה — רשת חברתית לקריאת ספרים והמלצות חכמות",
  description:
    "גלה ספרים חדשים ומומלצים לפי הטעם שלך, התחבר לקוראים עם טעם דומה ושתף ספרים שסיימת לקרוא.",
  appleWebApp: {
    capable: true,
    title: "סימנייה",
    statusBarStyle: "default",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="he"
      dir="rtl"
      className={`${rubik.variable} ${assistant.variable} ${frankRuhl.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans selection:bg-amber-200/70 selection:text-stone-900">
        {children}
      </body>
    </html>
  );
}
