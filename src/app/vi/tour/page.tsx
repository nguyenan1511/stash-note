import type { Metadata } from "next";
import { Tour } from "@/components/tour";

export const metadata: Metadata = {
  title: "Ảnh demo — bên trong ứng dụng",
  description: "Stash trông thế nào bên trong: dự án, tìm bằng ⌘K, task, vault mật khẩu, phím tắt, câu lệnh và mã hoá đầu-cuối.",
  alternates: { canonical: "/vi/tour", languages: { en: "/tour", vi: "/vi/tour" } },
};

export default function TourPageVi() {
  return <Tour lang="vi" />;
}
