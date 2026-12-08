import type { PlaygroundCopy } from "@/components/encryption-playground";
// Words on the landing page, in English (/) and Vietnamese (/vi).
// The promise: save the things you use every day, find them again in a second, and see where each project stands.

export type Lang = "en" | "vi";

type Card = { t: string; d: string };

export type LandingCopy = {
  nav: { features: string; tour: string; tourHref: string; download: string; downloadHref: string; security: string; signIn: string; getStarted: string; theme: string; otherLang: string; otherHref: string; signInHref: string; registerHref: string };
  hero: { badge: string; h1: [string, string]; sub: string; cta: string; signIn: string; fine: string; desktop: string; search: string };
  demo: { paste: string; saved: string; copied: string; notes: string };
  how: { eyebrow: string; title: string; steps: [Card, Card, Card] };
  features: {
    eyebrow: string;
    title: string;
    sub: string;
    find: Card;
    commands: Card;
    status: Card;
    vault: Card;
    notes: Card;
    watch: Card;
    sketch: Card;
    statusWords: { todo: string; doing: string; done: string; lastNote: string };
  };
  security: { eyebrow: string; title: string; sub: string; flow: [Card, Card, Card]; points: [Card, Card, Card]; note: string; playground: PlaygroundCopy };
  closing: { title: string; sub: string };
};

export const COPY: Record<Lang, LandingCopy> = {
  en: {
    nav: { features: "Features", tour: "Screenshots", tourHref: "/tour", download: "Desktop app", downloadHref: "/download", security: "Security", signIn: "Sign in", getStarted: "Get started", theme: "Toggle dark mode", otherLang: "Tiếng Việt", otherHref: "/vi", signInHref: "/login", registerHref: "/login?mode=register" },
    hero: {
      badge: "End-to-end encrypted · we can't read your notes",
      h1: ["Save it once.", "Find it in a second."],
      sub: "The links, commands, passwords and notes you reach for every day — and where each project stands. Stashed by project, found with ⌘K.",
      cta: "Create your free stash",
      signIn: "Sign in",
      fine: "Free · just a username and a password · no email needed",
      desktop: "Also as an app for macOS and Windows →",
      search: "Search everything…",
    },
    demo: { paste: "Paste anything…", saved: "Saved", copied: "Copied: pnpm build && vercel --prod", notes: "Latest note" },
    how: {
      eyebrow: "How it works",
      title: "Save fast. Find fast. Know where every project stands.",
      steps: [
        { t: "Paste to save", d: "A link, a command, a snippet, a password or a quick note — paste it into a project and you're done. No folders to sort." },
        { t: "⌘K to find", d: "Type a few letters to search every project, note, secret and command. Enter opens it — or copies the command." },
        { t: "Keep the status", d: "Tasks move from to do to doing to done, with notes alongside. Open a project and see where it stands." },
      ],
    },
    features: {
      eyebrow: "Features",
      title: "Everything you reach for, every day.",
      sub: "Each project keeps its own notes, links, secrets, commands and tasks — one place instead of ten tabs.",
      find: { t: "Find anything", d: "⌘K searches every project, note, secret and command. Enter copies a command straight away." },
      commands: { t: "Commands", d: "Session IDs and scripts you run every day. Type name: command to save, one click to copy." },
      status: { t: "Project status", d: "To do, doing, done — plus the latest note — for every project, so nothing slips." },
      vault: { t: "Vault", d: "Passwords, API keys and .env files, encrypted before they leave your device." },
      notes: { t: "Notes & links", d: "Paste a link and get a card; paste code and it's highlighted." },
      watch: { t: "Watch later", d: "Save YouTube, TikTok or Facebook videos and watch them inside Stash." },
      sketch: { t: "Sketch notes", d: "Think in boxes and arrows on a hand-drawn board." },
      statusWords: { todo: "To do", doing: "Doing", done: "Done", lastNote: "Latest note" },
    },
    security: {
      eyebrow: "Security",
      title: "Your secrets stay yours.",
      sub: "Projects, notes, tasks, files and the vault are encrypted in your browser before they are sent. The server stores only ciphertext — we can't read it, and you can check that yourself.",
      flow: [
        { t: "Your password", d: "stays on this device" },
        { t: "Encrypted here", d: "with your own key" },
        { t: "Stash stores", d: "ciphertext only" },
      ],
      points: [
        { t: "Your password never leaves your device", d: "It's turned into keys in your browser (PBKDF2-SHA256). The server only sees a hash, which it hashes again." },
        { t: "Everything is sealed before upload", d: "Notes, tasks, sketches, files, commands, links and the vault are encrypted with a key only you hold. The server refuses plain text." },
        { t: "Sharing stays private too", d: "What you share is encrypted again with the other person's public key. Nothing is public, and Settings shows exactly what the server sees." },
      ],
      note: "Only you hold the key, so a forgotten password can't be reset — keep it somewhere safe. How it works and its limits: stashnote.space/security",
      playground: {
        title: "Try it — right here, in this tab",
        sub: "Type a password and a note. Your browser turns them into what Stash would store, using the same code the app runs. Then try opening it with another password.",
        password: "Password",
        note: "A note",
        sample: "Office Wi-Fi: sunflower-42",
        step1: "Your password became a key in {ms} ms (PBKDF2, 600,000 rounds) — on this device.",
        step1Busy: "Making a key from your password…",
        step2: "What Stash's server would store",
        step3: "Open it again",
        openWith: "With the password",
        opened: "Decrypted:",
        wrong: "Can't decrypt — wrong password. Without your password the server can't either.",
        again: "Encrypt again",
        footer: "Nothing here leaves your browser: open developer tools → Network and watch — no request is made. Encrypting the same note twice gives different ciphertext, so nothing can be guessed from it.",
      },
    },
    closing: { title: "Start your stash.", sub: "Free. Works in any browser — add it to your Home Screen and it opens like an app." },
  },

  vi: {
    nav: { features: "Tính năng", tour: "Ảnh demo", tourHref: "/vi/tour", download: "App máy tính", downloadHref: "/vi/download", security: "Bảo mật", signIn: "Đăng nhập", getStarted: "Bắt đầu", theme: "Đổi giao diện sáng / tối", otherLang: "English", otherHref: "/", signInHref: "/login?lang=vi", registerHref: "/login?mode=register&lang=vi" },
    hero: {
      badge: "Mã hoá đầu-cuối · chúng tôi không đọc được ghi chú của bạn",
      h1: ["Lưu một lần.", "Tìm trong một giây."],
      sub: "Link, câu lệnh, mật khẩu và ghi chú bạn dùng mỗi ngày — cùng tình trạng của từng dự án. Gọn theo dự án, tìm lại bằng ⌘K.",
      cta: "Tạo stash miễn phí",
      signIn: "Đăng nhập",
      fine: "Miễn phí · chỉ cần username và mật khẩu · không cần email",
      desktop: "Có cả app cho macOS và Windows →",
      search: "Tìm mọi thứ…",
    },
    demo: { paste: "Dán bất cứ thứ gì…", saved: "Đã lưu", copied: "Đã copy: pnpm build && vercel --prod", notes: "Ghi chú mới nhất" },
    how: {
      eyebrow: "Cách dùng",
      title: "Lưu nhanh. Tìm nhanh. Biết dự án đang tới đâu.",
      steps: [
        { t: "Dán là lưu", d: "Link, câu lệnh, đoạn code, mật khẩu hay một ghi chú nhanh — dán vào dự án là xong, không cần sắp xếp thư mục." },
        { t: "⌘K là thấy", d: "Gõ vài chữ để tìm trong mọi dự án, ghi chú, mật khẩu và câu lệnh. Enter để mở — hoặc copy câu lệnh." },
        { t: "Ghi lại tình trạng", d: "Việc đi từ cần làm → đang làm → xong, kèm ghi chú bên cạnh. Mở dự án là biết đang tới đâu." },
      ],
    },
    features: {
      eyebrow: "Tính năng",
      title: "Mọi thứ bạn cần mỗi ngày, ở một chỗ.",
      sub: "Mỗi dự án có ghi chú, link, mật khẩu, câu lệnh và việc cần làm riêng — một chỗ thay cho mười tab.",
      find: { t: "Tìm mọi thứ", d: "⌘K tìm trong mọi dự án, ghi chú, mật khẩu và câu lệnh. Enter là copy câu lệnh ngay." },
      commands: { t: "Câu lệnh", d: "Session ID và script bạn chạy mỗi ngày. Gõ tên: lệnh để lưu, một chạm để copy." },
      status: { t: "Tình trạng dự án", d: "Cần làm, đang làm, xong — kèm ghi chú mới nhất — cho từng dự án, không sót việc nào." },
      vault: { t: "Vault", d: "Mật khẩu, API key và file .env, được mã hoá trước khi rời khỏi máy bạn." },
      notes: { t: "Ghi chú & link", d: "Dán link thành thẻ xem trước; dán code là tự tô màu." },
      watch: { t: "Xem sau", d: "Lưu video YouTube, TikTok, Facebook và xem ngay trong Stash." },
      sketch: { t: "Sketch", d: "Vẽ ý tưởng bằng ô và mũi tên kiểu vẽ tay." },
      statusWords: { todo: "Cần làm", doing: "Đang làm", done: "Xong", lastNote: "Ghi chú mới nhất" },
    },
    security: {
      eyebrow: "Bảo mật",
      title: "Bí mật của bạn là của bạn.",
      sub: "Dự án, ghi chú, task, file và vault được mã hoá ngay trong trình duyệt trước khi gửi đi. Server chỉ lưu dữ liệu đã mã hoá — chúng tôi không đọc được, và bạn tự kiểm tra được.",
      flow: [
        { t: "Mật khẩu của bạn", d: "nằm trên máy này" },
        { t: "Mã hoá tại đây", d: "bằng khoá của riêng bạn" },
        { t: "Stash chỉ lưu", d: "dữ liệu đã mã hoá" },
      ],
      points: [
        { t: "Mật khẩu không rời khỏi máy", d: "Trình duyệt biến mật khẩu thành khoá (PBKDF2-SHA256). Server chỉ nhận một mã băm và băm thêm lần nữa." },
        { t: "Mọi thứ được niêm phong trước khi tải lên", d: "Ghi chú, task, sketch, file, câu lệnh, link và vault được mã hoá bằng khoá chỉ bạn giữ. Server từ chối dữ liệu chưa mã hoá." },
        { t: "Chia sẻ cũng riêng tư", d: "Thứ bạn chia sẻ được mã hoá lại bằng khoá công khai của người nhận. Không có gì công khai, và phần Cài đặt cho bạn xem chính xác server thấy gì." },
      ],
      note: "Chỉ bạn giữ khoá, nên quên mật khẩu thì không khôi phục được — hãy cất nó ở nơi an toàn. Cách hoạt động và giới hạn: stashnote.space/security",
      playground: {
        title: "Thử ngay tại đây, trong tab này",
        sub: "Gõ một mật khẩu và một ghi chú. Trình duyệt sẽ biến chúng thành thứ Stash lưu trên server — dùng đúng đoạn code mà app đang chạy. Rồi thử mở lại bằng mật khẩu khác.",
        password: "Mật khẩu",
        note: "Một ghi chú",
        sample: "Wi-Fi văn phòng: hoahuongduong-42",
        step1: "Mật khẩu đã thành khoá sau {ms} ms (PBKDF2, 600.000 vòng) — ngay trên máy này.",
        step1Busy: "Đang tạo khoá từ mật khẩu…",
        step2: "Thứ server của Stash sẽ lưu",
        step3: "Mở lại",
        openWith: "Bằng mật khẩu",
        opened: "Đã giải mã:",
        wrong: "Không giải mã được — sai mật khẩu. Không có mật khẩu của bạn thì server cũng vậy.",
        again: "Mã hoá lại",
        footer: "Không có gì ở đây rời khỏi trình duyệt: mở Developer tools → Network để xem — không có request nào. Mã hoá cùng một ghi chú hai lần cho ra hai chuỗi khác nhau, nên không đoán được gì từ đó.",
      },
    },
    closing: { title: "Bắt đầu stash của bạn.", sub: "Miễn phí. Chạy trên mọi trình duyệt — thêm vào màn hình chính là dùng như một app." },
  },
};
