// Shown at once while the next page of the host console is being prepared.
export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Loading</span>
      <div aria-hidden className="space-y-3">
        <div className="skel h-9 w-1/2 max-w-sm" />
        <div className="skel h-5 w-full max-w-lg" />
      </div>
      <div aria-hidden className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skel h-24" />
        ))}
      </div>
      <div aria-hidden className="skel h-72" />
    </div>
  );
}
