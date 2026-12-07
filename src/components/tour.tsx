import Link from "next/link";

// Public "screenshots" page (/tour, /vi/tour): what the app looks like inside, with a made-up demo account.
// Images live in public/screenshots (WebP, 2× for sharp screens).

type Shot = { file: string; w: number; h: number; title: string; text: string };
type Copy = {
  back: string;
  backHref: string;
  title: string;
  intro: string;
  note: string;
  shots: Shot[];
  cta: string;
  ctaHref: string;
  secondary: string;
  secondaryHref: string;
  open: string;
};

const FULL = { w: 2880, h: 1800 };

export const TOUR_COPY: Record<"en" | "vi", Copy> = {
  en: {
    back: "← Stash",
    backHref: "/",
    title: "A look inside Stash",
    intro: "Screenshots of the app with a demo account — every project, note and password here is made up.",
    note: "Click a screenshot to open it full size.",
    open: "Open full size",
    cta: "Try it free",
    ctaHref: "/login?mode=register",
    secondary: "How the encryption works",
    secondaryHref: "/security",
    shots: [
      { file: "01-project", ...FULL, title: "Everything for a project in one place", text: "Notes, commands and links grouped by section. Paste to save; the list on the left, the note on the right." },
      { file: "02-search", ...FULL, title: "⌘K finds anything in a second", text: "Search every project, note, command and page at once. Enter opens it, or copies a command." },
      { file: "03-tasks", ...FULL, title: "Simple tasks per project", text: "To do, in progress, done — with priority, due date and tags. Type “!high #tag ^fri” to set them as you write." },
      { file: "04-vault", ...FULL, title: "A vault for accounts and passwords", text: "Type “you@mail.com/password” and press Enter. Encrypted on your device; unlock with your password or Touch ID." },
      { file: "05-shortcuts", w: 2268, h: 756, title: "Your own keyboard shortcuts", text: "Jump straight to a project, a page or any link. Saved to your account, so they work on every computer." },
      { file: "06-commands", ...FULL, title: "Commands you use every day", text: "Claude sessions, skills, ssh, deploy scripts — one click to copy." },
      { file: "07-security-demo", w: 2272, h: 994, title: "Try the encryption without an account", text: "On the homepage: type a note and a password and watch it turn into ciphertext — then try a wrong password." },
      { file: "08-server-sees", ...FULL, title: "See what the server sees", text: "Settings shows your data as the server stores it, next to what you see. The server only ever has ciphertext." },
    ],
  },
  vi: {
    back: "← Stash",
    backHref: "/vi",
    title: "Bên trong Stash trông thế nào",
    intro: "Ảnh chụp app với một tài khoản demo — mọi dự án, ghi chú và mật khẩu ở đây đều là dữ liệu giả.",
    note: "Bấm vào ảnh để xem cỡ lớn.",
    open: "Xem cỡ lớn",
    cta: "Dùng thử miễn phí",
    ctaHref: "/login?mode=register&lang=vi",
    secondary: "Cách mã hoá hoạt động",
    secondaryHref: "/security",
    shots: [
      { file: "01-project", ...FULL, title: "Mọi thứ của một dự án ở một chỗ", text: "Ghi chú, câu lệnh, link gom theo nhóm. Dán vào là lưu; danh sách bên trái, nội dung bên phải." },
      { file: "02-search", ...FULL, title: "⌘K tìm mọi thứ trong một giây", text: "Tìm cùng lúc trong mọi dự án, ghi chú, câu lệnh và trang. Enter để mở, hoặc copy câu lệnh." },
      { file: "03-tasks", ...FULL, title: "Task đơn giản cho từng dự án", text: "Cần làm, đang làm, xong — kèm độ ưu tiên, hạn và tag. Gõ “!high #tag ^fri” để đặt ngay khi viết." },
      { file: "04-vault", ...FULL, title: "Vault cất account và mật khẩu", text: "Gõ “you@mail.com/password” rồi Enter. Mã hoá ngay trên máy bạn; mở bằng mật khẩu hoặc vân tay." },
      { file: "05-shortcuts", w: 2268, h: 756, title: "Phím tắt của riêng bạn", text: "Nhảy thẳng tới dự án, trang hay link bất kỳ. Lưu theo tài khoản nên máy nào cũng dùng được." },
      { file: "06-commands", ...FULL, title: "Câu lệnh dùng hằng ngày", text: "Session Claude, skill, ssh, script deploy — bấm một lần là copy." },
      { file: "07-security-demo", w: 2272, h: 994, title: "Thử mã hoá mà không cần tài khoản", text: "Ngay trên trang chủ: gõ một ghi chú và mật khẩu, xem nó thành chuỗi mã hoá — rồi thử mở bằng mật khẩu sai." },
      { file: "08-server-sees", ...FULL, title: "Xem server thấy gì", text: "Trong Cài đặt: dữ liệu đúng như server đang lưu, đặt cạnh thứ bạn thấy. Server chỉ có chuỗi đã mã hoá." },
    ],
  },
};

export function Tour({ lang }: { lang: "en" | "vi" }) {
  const c = TOUR_COPY[lang];
  return (
    <main className="mx-auto max-w-[1200px] px-5 pb-24 pt-10">
      <Link href={c.backHref} className="text-[13px] text-muted hover:text-fg">
        {c.back}
      </Link>
      <h1 className="mt-4 text-[34px] font-bold leading-tight tracking-[-0.03em]">{c.title}</h1>
      <p className="mt-3 max-w-[640px] text-[15.5px] leading-relaxed text-muted">
        {c.intro} {c.note}
      </p>
      <div className="mt-6 flex flex-wrap gap-2.5">
        <Link href={c.ctaHref} className="press inline-flex h-11 items-center rounded-full bg-fg px-5 text-[15px] font-semibold text-bg hover:bg-fg/90">
          {c.cta}
        </Link>
        <Link href={c.secondaryHref} className="press inline-flex h-11 items-center rounded-full border border-fg/[0.14] bg-fg/[0.04] px-5 text-[15px] font-medium hover:bg-fg/[0.08]">
          {c.secondary}
        </Link>
      </div>

      {/* two per row from tablet width up; every image sits in the same 16:10 frame so the rows line up */}
      <div className="mt-14 grid gap-x-8 gap-y-14 md:grid-cols-2">
        {c.shots.map((s, i) => (
          <section key={s.file} id={s.file} className="flex flex-col">
            <a
              href={`/screenshots/${s.file}.webp`}
              target="_blank"
              rel="noopener"
              title={c.open}
              className="group grid aspect-[16/10] place-items-center overflow-hidden rounded-[14px] border border-fg/[0.1] bg-fg/[0.03] shadow-[0_24px_60px_-30px_rgba(0,0,0,0.35)] transition hover:border-fg/25"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- static WebP already sized for 2× screens */}
              <img
                src={`/screenshots/${s.file}.webp`}
                alt={s.title}
                width={s.w / 2}
                height={s.h / 2}
                loading={i < 4 ? "eager" : "lazy"}
                decoding="async"
                className={s.w / s.h > 1.7 ? "h-auto w-[92%] rounded-[10px] border border-fg/[0.08] object-contain" : "h-full w-full object-cover object-left-top"}
              />
            </a>
            <h2 className="mt-5 text-[19px] font-semibold tracking-[-0.02em]">
              <span className="mr-2 text-faint tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              {s.title}
            </h2>
            <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">{s.text}</p>
          </section>
        ))}
      </div>

      <div className="mt-20 flex flex-wrap items-center justify-center gap-2.5">
        <Link href={c.ctaHref} className="press inline-flex h-11 items-center rounded-full bg-fg px-5 text-[15px] font-semibold text-bg hover:bg-fg/90">
          {c.cta}
        </Link>
        <Link href={c.secondaryHref} className="press inline-flex h-11 items-center rounded-full border border-fg/[0.14] bg-fg/[0.04] px-5 text-[15px] font-medium hover:bg-fg/[0.08]">
          {c.secondary}
        </Link>
      </div>
    </main>
  );
}
