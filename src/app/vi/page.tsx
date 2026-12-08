import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/server/auth";
import { isDesktopApp } from "@/lib/server/desktop";
import { Landing } from "@/components/landing";

const title = "Stash — Lưu một lần, tìm trong một giây";
const description =
  "Lưu link, câu lệnh, mật khẩu và ghi chú dùng hằng ngày theo từng dự án, tìm lại bằng ⌘K và theo dõi tình trạng dự án. Vault mã hoá ngay trên máy bạn.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/vi", languages: { en: "/", vi: "/vi", "x-default": "/" } },
  openGraph: { title, description, url: "/vi", locale: "vi_VN" },
  twitter: { title, description },
};

export default async function HomeVi() {
  if (await getUser()) redirect("/projects");
  if (await isDesktopApp()) redirect("/login?lang=vi");
  return <Landing lang="vi" />;
}
