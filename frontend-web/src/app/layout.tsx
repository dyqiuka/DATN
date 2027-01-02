import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HR-Insight AI · Nền tảng Đánh giá & Phát triển Nhân sự Thông minh",
  description: "Hệ thống Quản trị & Đánh giá Chất lượng Nhân sự Định kỳ tích hợp HR-Insight Adaptive Hybrid, SHAP 3 nhánh & Counterfactual",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
        />
      </head>
      <body className="antialiased font-sans selection:bg-indigo-500/20 selection:text-indigo-900">
        {children}
      </body>
    </html>
  );
}
