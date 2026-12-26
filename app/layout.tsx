import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "上松ゆっくり塾｜AI添削プロンプト作成",
  description:
    "和文英訳・自由英作文・世界史/日本史論述・生物記述を、自分のChatGPT / Claude / Geminiで厳しめに採点・コーチさせるための指示文作成ツール。",
  openGraph: {
    title: "上松ゆっくり塾｜AI添削プロンプト作成",
    description:
      "API不要・登録不要。手元のチャットAIにそのまま貼って使える採点・思考コーチ用プロンプトを作れます。",
    type: "website",
    locale: "ja_JP",
  },
};

export const viewport: Viewport = {
  themeColor: "#1f3a5f",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700&family=Noto+Serif+JP:wght@400;600;700&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
