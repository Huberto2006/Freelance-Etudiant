"use client";

import { clsx } from "clsx";
import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

/**
 * Accordéon accessible à ouverture/fermeture fluide (grid-template-rows 0fr -> 1fr).
 * Peut être utilisé en mode non contrôlé (`ouvertParDefaut`) ou contrôlé (`ouvert`).
 */
export function AnimatedAccordion({
  titre,
  ouvert: ouvertControle,
  ouvertParDefaut = false,
  onBasculer,
  className,
  classeBouton,
  classeContenu,
  children,
}: {
  titre: ReactNode;
  ouvert?: boolean;
  ouvertParDefaut?: boolean;
  onBasculer?: (ouvert: boolean) => void;
  className?: string;
  classeBouton?: string;
  classeContenu?: string;
  children: ReactNode;
}) {
  const [ouvertLocal, setOuvertLocal] = useState(ouvertParDefaut);
  const estOuvert = ouvertControle ?? ouvertLocal;
  const idContenu = useId();
  const idBouton = useId();

  function basculer() {
    const suivant = !estOuvert;
    if (ouvertControle === undefined) {
      setOuvertLocal(suivant);
    }
    onBasculer?.(suivant);
  }

  return (
    <div className={className}>
      <button
        id={idBouton}
        type="button"
        aria-expanded={estOuvert}
        aria-controls={idContenu}
        onClick={basculer}
        className={clsx(
          "flex min-h-12 w-full cursor-pointer items-center justify-between gap-4 px-4 py-3 text-left text-sm font-medium text-ink transition-colors hover:bg-ink/5 focus-visible:outline-2 focus-visible:-outline-offset-2",
          classeBouton,
        )}
      >
        <span>{titre}</span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={clsx(
            "shrink-0 text-ink-soft transition-transform duration-200 ease-out-soft motion-reduce:transition-none",
            estOuvert && "rotate-180 text-ink",
          )}
        />
      </button>

      <div
        id={idContenu}
        role="region"
        aria-labelledby={idBouton}
        aria-hidden={!estOuvert}
        inert={!estOuvert}
        data-ouvert={estOuvert}
        className="accordeon-grille"
      >
        <div>
          <div className={clsx("px-4 pb-4 text-sm leading-relaxed text-ink-soft", classeContenu)}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
