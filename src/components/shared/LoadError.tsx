import { Button } from "@/components/ui/button";

/** Shown when a page's data could not be loaded, so an error never looks like "nothing here" or an endless spinner. */
export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center">
      <p className="font-medium text-red-700">Could not load this</p>
      <p className="mt-1 text-sm text-slate-500">The server did not answer. Your data is safe.</p>
      <Button variant="secondary" className="mt-4" onClick={onRetry}>Try again</Button>
    </div>
  );
}
