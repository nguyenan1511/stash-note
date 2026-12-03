/** Shown inside the app shell for the instant between a click and the page arriving (sidebar stays put). */
export default function Loading() {
  return (
    <div className="p-2.5" aria-busy="true" aria-label="Loading">
      <div className="glass h-[calc(100dvh-20px)] animate-pulse rounded-[18px] opacity-60" />
    </div>
  );
}
