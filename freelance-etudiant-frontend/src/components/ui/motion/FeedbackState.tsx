import { clsx } from "clsx";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";

/**
 * Indicateur de succès discret pour les retours inline de formulaires
 * et étapes validées (paiements, livraisons, profil).
 */
export function SuccessState({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={clsx(
        "entree-echelle flex items-start gap-2.5 rounded-lg border border-rice/30 bg-rice/10 px-3.5 py-2.5 text-sm text-rice",
        className,
      )}
    >
      <CircleCheck size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/**
 * Indicateur d'erreur cohérent pour les formulaires et actions.
 */
export function ErrorState({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={clsx(
        "entree-remonte flex items-start gap-2.5 rounded-lg border border-brique/30 bg-brique/10 px-3.5 py-2.5 text-sm text-brique",
        className,
      )}
    >
      <CircleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/**
 * Indicateur de chargement compact réutilisable (respecte motion-safe).
 */
export function LoadingSpinner({
  size = 16,
  libelle,
  className,
}: {
  size?: number;
  libelle?: string;
  className?: string;
}) {
  return (
    <span className={clsx("inline-flex items-center gap-2 text-sm text-ink-soft", className)}>
      <LoaderCircle
        size={size}
        aria-hidden="true"
        className="shrink-0 motion-safe:animate-spin"
      />
      {libelle && <span>{libelle}</span>}
    </span>
  );
}
