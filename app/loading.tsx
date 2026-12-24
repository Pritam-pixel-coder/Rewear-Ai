export default function Loading() {
  return (
    <div
      aria-label="Loading"
      role="status"
      className="motion-safe:animate-pulse space-y-6"
    >
      <div className="h-12 w-60 rounded bg-black/10" />
      <div className="h-80 rounded-2xl bg-black/5" />
    </div>
  );
}
