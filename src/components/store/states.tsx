import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <h2 className="text-3xl">{title}</h2>
      <div className="rule-coral mx-auto mt-5" />
      {body && <p className="mt-5 text-sm text-muted-foreground">{body}</p>}
      {action && <div className="mt-8">{action}</div>}
    </div>
  );
}

export function ErrorState({ onRetry, message }: { onRetry?: () => void; message?: string }) {
  return (
    <div role="alert" className="mx-auto max-w-md py-20 text-center">
      <h2 className="text-3xl">Something went wrong</h2>
      <p className="mt-4 text-sm text-muted-foreground">
        {message ?? "We couldn't load this right now."}
      </p>
      {onRetry && (
        <Button variant="outline" className="mt-8" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
