import { Button } from './Button';
import { AlertIcon } from './icons';

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="text-rose-700">
        <AlertIcon width={28} height={28} />
      </span>
      <div>
        <p className="font-semibold text-slate-900">Something went wrong</p>
        <p className="mt-1 text-sm text-slate-600">{message}</p>
      </div>
      {onRetry && <Button onClick={onRetry}>Try again</Button>}
    </div>
  );
}
