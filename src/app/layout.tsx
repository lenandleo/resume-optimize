import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "resume-optimize - JD 定制简历优化 Agent",
  description: "基于目标岗位 JD，诊断简历、匹配岗位要求、挖掘经历、重构表达，并生成面试准备材料",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
