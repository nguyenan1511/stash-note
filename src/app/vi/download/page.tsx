import type { Metadata } from "next";
import { Download } from "@/components/download";

export const metadata: Metadata = {
  title: "Tải app cho máy tính",
  description: "Stash cho macOS và Windows: ghi chú, câu lệnh và mật khẩu trong cửa sổ riêng, bấm ⌥⌘K từ bất kỳ app nào. Miễn phí.",
  alternates: { canonical: "/vi/download", languages: { en: "/download", vi: "/vi/download" } },
};

export default function DownloadPageVi() {
  return <Download lang="vi" />;
}
