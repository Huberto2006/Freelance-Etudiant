"use client";

import { clsx } from "clsx";
import { useEffect, useRef, type ElementType, type ReactNode } from "react";

import { useReducedMotion } from "@/hooks/useReducedMotion";

/**
 * Révélation progressive au défilement via IntersectionObserver (une seule fois).
 *
 * Garanties d'accessibilité et de performance :
 * - Au rendu serveur (SSR) et à l'hydratation, le contenu reste visible par défaut
 *   (jamais masqué avant JavaScript).
 * - Les éléments déjà visibles dans la fenêtre ne sont jamais masqués.
 * - Seuls les éléments situés sous la ligne de flottaison passent brièvement à
 *   `data-reveal="attente"` puis révèlent en fondu/translation lorsqu'ils entrent
 *   dans la zone visible.
 * - Avec `prefers-reduced-motion: reduce`, aucun masquage ni transition.
 */
export function ScrollReveal({
  as: Element = "div",
  delai = 0,
  className,
  children,
}: {
  as?: ElementType;
  /** Délai optionnel en ms pour coordonner plusieurs blocs adjacents. */
  delai?: number;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const reduit = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || reduit || typeof IntersectionObserver === "undefined") {
      return;
    }

    const rect = el.getBoundingClientRect();
    const dejaVisible = rect.top < window.innerHeight * 0.96;
    if (dejaVisible) {
      el.dataset.reveal = "visible";
      return;
    }

    el.dataset.reveal = "attente";

    const observateur = new IntersectionObserver(
      (entrees) => {
        if (entrees.some((e) => e.isIntersecting)) {
          el.dataset.reveal = "visible";
          observateur.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -24px 0px" },
    );

    observateur.observe(el);
    return () => observateur.disconnect();
  }, [reduit]);

  return (
    <Element
      ref={ref}
      className={clsx("scroll-reveal", className)}
      style={delai > 0 ? { transitionDelay: `${delai}ms` } : undefined}
    >
      {children}
    </Element>
  );
}
