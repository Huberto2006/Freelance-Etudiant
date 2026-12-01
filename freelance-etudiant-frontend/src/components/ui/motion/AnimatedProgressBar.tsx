import { clsx } from "clsx";

const TONS = {
  ocre: "bg-ocre",
  rice: "bg-rice",
  bleu: "bg-bleu",
  brique: "bg-brique",
} as const;

/**
 * Barre de progression animée via `scaleX` (accélération matérielle GPU).
 * Respecte `prefers-reduced-motion` via CSS global.
 */
export function AnimatedProgressBar({
  valeur,
  max = 100,
  libelle,
  ton = "ocre",
  className,
}: {
  valeur: number;
  max?: number;
  libelle: string;
  ton?: keyof typeof TONS;
  className?: string;
}) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, valeur / max)) : 0;

  return (
    <div
      className={clsx(
        "h-2.5 w-full overflow-hidden rounded-full bg-ink/10",
        className,
      )}
      role="progressbar"
      aria-valuenow={Math.round(valeur)}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={libelle}
    >
      <div
        className={clsx(
          "h-full origin-left rounded-full transition-transform duration-500 ease-out-soft",
          TONS[ton],
        )}
        style={{ transform: `scaleX(${ratio})` }}
      />
    </div>
  );
}
