import { discountPercent, formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";

export function Price({
  price,
  compareAt,
  className,
}: {
  price: number;
  compareAt?: number | null;
  className?: string;
}) {
  const pct = discountPercent(price, compareAt);
  return (
    <p className={cn("flex flex-wrap items-baseline gap-x-2 text-sm", className)}>
      <span className="font-medium">{formatINR(price)}</span>
      {pct && compareAt && (
        <>
          <s
            className="text-muted-foreground"
            aria-label={`Original price ${formatINR(compareAt)}`}
          >
            {formatINR(compareAt)}
          </s>
          <span className="text-xs tracking-wider text-accent-strong">{pct}% off</span>
        </>
      )}
    </p>
  );
}
