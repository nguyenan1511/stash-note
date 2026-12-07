import type { Metadata } from "next";
import Link from "next/link";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Security — how Stash encrypts your data, and its limits",
  description: "Stash encrypts projects, notes, tasks, files and passwords in your browser. The server stores only ciphertext. Here is exactly how, and what it does not protect against.",
  alternates: { canonical: `${SITE_URL}/security` },
};

const BUILD = process.env.VERCEL_GIT_COMMIT_SHA ?? "";
const REPO = "https://github.com/nguyenan1511/stash-note";

function H({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-10 text-[20px] font-semibold tracking-[-0.02em]">{children}</h2>;
}

export default function SecurityPage() {
  return (
    <main className="mx-auto max-w-[720px] px-5 pb-20 pt-10 text-[15px] leading-relaxed text-fg/85">
      <Link href="/" className="text-[13px] text-muted hover:text-fg">← Stash</Link>
      <h1 className="mt-4 text-[32px] font-bold leading-tight tracking-[-0.03em] text-fg">How Stash protects your data</h1>
      <p className="mt-3 text-muted">
        Short version: what you write is encrypted in your browser with a key made from your password, before it is sent. The server stores and returns
        ciphertext it cannot read. Below is what that covers, how you can check it, and what it does <b>not</b> protect against.
      </p>

      <H>What is encrypted</H>
      <ul className="mt-3 list-disc space-y-1.5 pl-5">
        <li>Project names and descriptions</li>
        <li>Notes: title, section and content (text, links, code), and uploaded images and files</li>
        <li>Tasks: title, notes, tags, linked links and file names, and sketches</li>
        <li>Saved commands, and saved video / web links</li>
        <li>Vault items (passwords, keys, .env files)</li>
        <li>What you share with someone — encrypted again for that person</li>
      </ul>
      <p className="mt-3">
        Not encrypted, because the app needs them to work: your username and email, ids and dates, a task&apos;s status, priority and due date, project color and
        icon, pin and order, a note&apos;s type, file sizes, and who shares with whom. Someone with the database can see how much you store and when — not what it says.
      </p>

      <H>How it works</H>
      <ol className="mt-3 list-decimal space-y-2 pl-5">
        <li>Your password is stretched in the browser (PBKDF2-SHA256, 600,000 rounds) into a <i>master key</i>. Only a hash of a derived value is sent to sign in, and the server hashes it again.</li>
        <li>Your account has a random <i>content key</i> (AES-256-GCM) and a key pair (ECDH P-256). The server keeps them only encrypted with your master key.</li>
        <li>Each text field is encrypted with the content key before upload; each file gets its own random key. The server rejects any write of these fields that isn&apos;t ciphertext.</li>
        <li>After you sign in, the keys are kept in this browser as <i>non-extractable</i> keys (usable by the page, unreadable as bytes) until you sign out.</li>
        <li>Sharing: your browser encrypts a copy for the other person with a fresh key, wrapped with their public key. Only their private key opens it. When you edit, your browser refreshes the copy.</li>
        <li>Optional fingerprint / Face ID unlock: a passkey on your device (WebAuthn PRF) releases a secret only after it checks it&apos;s you; your keys are stored encrypted with it. Stash never sees your fingerprint or that secret, and your password keeps working.</li>
      </ol>

      <H>Check it yourself</H>
      <ul className="mt-3 list-disc space-y-1.5 pl-5">
        <li>In the app, <b>Settings → See what the server sees</b> shows your data as stored, next to what you see.</li>
        <li>Open the browser&apos;s developer tools → Network: every <code>/api/</code> response carries <code>e1:…</code> ciphertext for the fields above.</li>
        <li>
          The source code is on <a href={REPO} className="font-medium text-fg underline">GitHub</a>
          {BUILD ? (
            <>
              ; this site runs commit <a href={`${REPO}/commit/${BUILD}`} className="font-mono text-[13px] text-fg underline">{BUILD.slice(0, 7)}</a>
            </>
          ) : null}
          . The encryption lives in <code>src/lib/e2e.ts</code>, <code>src/lib/content-key.ts</code> and <code>src/lib/crypto.ts</code>.
        </li>
      </ul>

      <H>Limits — what this does not protect against</H>
      <ul className="mt-3 list-disc space-y-2 pl-5">
        <li><b>A forgotten password can&apos;t be recovered.</b> Nobody else has your key, so the data is lost with it.</li>
        <li><b>You trust the code the site sends.</b> As with any web app, a changed server could send changed code. Matching the build number to the public source helps; it isn&apos;t a guarantee.</li>
        <li><b>A compromised device</b> (malware, a malicious browser extension) can see what you see.</li>
        <li><b>Link previews</b> (off by default): when you turn them on, the server opens the link to fetch its title, so it sees that address.</li>
        <li><b>Site icons</b> next to links load straight from that site (for public https sites), not through Stash — so that site sees your IP address when the icon loads, like when you open the link.</li>
        <li><b>Google Sheets import</b>: the sheet is fetched through the server once, then encrypted in your browser before it is saved.</li>
        <li><b>Data from before encryption</b> is encrypted automatically the next time you open the app; database backups made before that may keep the old plain copy for a few days until they expire.</li>
        <li><b>Metadata</b> listed above (dates, sizes, counts, status) is visible to the server.</li>
      </ul>
    </main>
  );
}
