/**
 * Paramètres centralisés du système d'animation de Kianja.
 *
 * Miroir JavaScript des jetons définis dans `src/app/globals.css`
 * (--ease-out-soft, --ease-emphase, --duree-rapide, --duree-base, --duree-lente).
 */
export const COURBE_DOUCE = [0.22, 1, 0.36, 1] as const;
export const COURBE_EMPHASE = [0.16, 1, 0.3, 1] as const;

/** Durées exprimées en secondes pour Motion. */
export const DUREE_RAPIDE = 0.15;
export const DUREE_BASE = 0.22;
export const DUREE_LENTE = 0.32;
export const DUREE_SECTION = 0.42;

/** Déplacements en pixels (subtils, 6 à 12 px). */
export const DEPLACEMENT_SUBTIL = 8;
export const DEPLACEMENT_SECTION = 12;

/** Facteurs d'échelle discrets (1.01 à 1.02 au survol). */
export const ECHELLE_SURVOL = 1.015;
export const ECHELLE_MODALE = 0.97;

/** Délai d'échelonnement entre éléments consécutifs (50 à 80 ms). */
export const DELAI_STAGGER = 0.055;

/** Configuration d'intersection par défaut pour les révélations au défilement. */
export const VIEWPORT_REVEAL = {
  once: true,
  amount: 0.12,
} as const;
