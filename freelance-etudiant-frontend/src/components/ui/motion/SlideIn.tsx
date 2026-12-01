import { clsx } from "clsx";
import type { ElementType, HTMLAttributes, ReactNode } from "react";

const CLASSES_DIRECTION = {
  haut: "entree-remonte",
  bas: "entree-descend",
  gauche: "entree-gauche",
  droite: "entree-droite",
} as const;

/**
 * Glissement directionnel léger (transform + opacity, 100 % CSS).
 * Compatible avec les Server Components et sans JavaScript supplémentaire.
 */
export function SlideIn({
  as: Element = "div",
  direction = "haut",
  delai,
  className,
  style,
  children,
  ...reste
}: HTMLAttributes<HTMLElement> & {
  as?: ElementType;
  direction?: keyof typeof CLASSES_DIRECTION;
  /** Délai en millisecondes (réservé aux séquences initiales). */
  delai?: number;
  children: ReactNode;
}) {
  return (
    <Element
      className={clsx(CLASSES_DIRECTION[direction], className)}
      style={delai ? { ...style, animationDelay: `${delai}ms` } : style}
      {...reste}
    >
      {children}
    </Element>
  );
}
