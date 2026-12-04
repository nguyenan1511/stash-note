// Words on the sign-in / sign-up page. English by default, Vietnamese with ?lang=vi (linked from /vi).

export type AuthLang = "en" | "vi";

export const AUTH_COPY = {
  en: {
    home: "/",
    otherLang: { label: "VI", href: "/login?lang=vi", name: "Tiếng Việt" },
    theme: "Toggle dark mode",
    tabs: { login: "Sign in", register: "Create account" },
    title: { login: "Welcome back", register: "Create your stash" },
    sub: { login: "Sign in to pick up where you left off.", register: "Free. Just a username and a password — no email needed." },
    username: "Username",
    usernameOrEmail: "Username or email",
    password: "Password",
    confirm: "Confirm password",
    show: "Show password",
    hide: "Hide password",
    available: "Available",
    checking: "Checking…",
    tooShort: "Password needs at least 8 characters",
    mismatch: "Passwords don't match",
    strength: ["Too short", "Weak", "Okay", "Good", "Strong"],
    submit: { login: "Sign in", register: "Create account" },
    warning: "Your password encrypts your vault, so it can't be reset. Keep it somewhere safe.",
    switch: { login: ["New here?", "Create an account"], register: ["Already have an account?", "Sign in"] },
    failed: "Something went wrong",
    side: {
      h1: ["Save it once.", "Find it in a second."],
      points: [
        { t: "Paste to save", d: "Links, commands, snippets and notes — straight into a project." },
        { t: "⌘K to find", d: "Search every project, note, secret and command at once." },
        { t: "Keep the status", d: "To do, doing, done — and the latest note — per project." },
      ],
      secure: { t: "End-to-end encrypted vault", d: "Your password never leaves this device. We only store data we can't read." },
    },
  },
  vi: {
    home: "/vi",
    otherLang: { label: "EN", href: "/login", name: "English" },
    theme: "Đổi giao diện sáng / tối",
    tabs: { login: "Đăng nhập", register: "Tạo tài khoản" },
    title: { login: "Chào mừng trở lại", register: "Tạo stash của bạn" },
    sub: { login: "Đăng nhập để làm tiếp từ chỗ bạn dừng.", register: "Miễn phí. Chỉ cần username và mật khẩu — không cần email." },
    username: "Username",
    usernameOrEmail: "Username hoặc email",
    password: "Mật khẩu",
    confirm: "Nhập lại mật khẩu",
    show: "Hiện mật khẩu",
    hide: "Ẩn mật khẩu",
    available: "Dùng được",
    checking: "Đang kiểm tra…",
    tooShort: "Mật khẩu cần ít nhất 8 ký tự",
    mismatch: "Mật khẩu không khớp",
    strength: ["Quá ngắn", "Yếu", "Tạm được", "Tốt", "Mạnh"],
    submit: { login: "Đăng nhập", register: "Tạo tài khoản" },
    warning: "Mật khẩu dùng để mã hoá vault nên không thể khôi phục. Hãy cất nó ở nơi an toàn.",
    switch: { login: ["Chưa có tài khoản?", "Tạo tài khoản"], register: ["Đã có tài khoản?", "Đăng nhập"] },
    failed: "Có lỗi xảy ra",
    side: {
      h1: ["Lưu một lần.", "Tìm trong một giây."],
      points: [
        { t: "Dán là lưu", d: "Link, câu lệnh, đoạn code, ghi chú — dán thẳng vào dự án." },
        { t: "⌘K là thấy", d: "Tìm cùng lúc trong mọi dự án, ghi chú, mật khẩu và câu lệnh." },
        { t: "Ghi lại tình trạng", d: "Cần làm, đang làm, xong — kèm ghi chú mới nhất — cho từng dự án." },
      ],
      secure: { t: "Vault mã hoá đầu-cuối", d: "Mật khẩu không rời khỏi máy này. Chúng tôi chỉ lưu dữ liệu mà chính mình không đọc được." },
    },
  },
} as const;

export type AuthCopy = (typeof AUTH_COPY)[AuthLang];
