// Shown at once while the next page of the member area is being prepared, so a tap always gets an answer.
export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="space-y-7">
      <span className="sr-only">Loading</span>
      <div aria-hidden className="space-y-3">
        <div className="skel h-10 w-2/3 max-w-md" />
        <div className="skel h-5 w-full max-w-xl" />
      </div>
      <div aria-hidden className="grid gap-4 sm:grid-cols-2">
        <div className="skel h-44" />
        <div className="skel h-44" />
      </div>
      <div aria-hidden className="skel h-64" />
    </div>
  );
}
