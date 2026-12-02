import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const title = "ミルラ・帳合 | 会計・簿記の相談事務所デモ";
const description = "個人事業主と小規模事業者向けの架空の会計・簿記事務所。対応業務と料金の目安を日英で確認し、初回相談の問い合わせを試せます。";

export const metadata: Metadata = {
  title,
  description,
  robots: { index: false, follow: false },
  openGraph: { title, description, type: "website", locale: "ja_JP", siteName: "ミルラ・帳合" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
