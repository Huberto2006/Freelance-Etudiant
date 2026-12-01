import type { Variants } from "motion/react";

import {
  DELAI_STAGGER,
  DEPLACEMENT_SECTION,
  DEPLACEMENT_SUBTIL,
  ECHELLE_MODALE,
} from "./config";
import {
  transitionPanneau,
  transitionRapide,
  transitionSection,
  transitionStandard,
} from "./transitions";

/** Fondu pur sans déplacement. */
export const varianteFondu: Variants = {
  cache: { opacity: 0 },
  visible: { opacity: 1, transition: transitionStandard },
  sortie: { opacity: 0, transition: transitionRapide },
};

/** Apparition par le bas (8 px). */
export const varianteFonduHaut: Variants = {
  cache: { opacity: 0, y: DEPLACEMENT_SUBTIL },
  visible: { opacity: 1, y: 0, transition: transitionStandard },
  sortie: { opacity: 0, y: -4, transition: transitionRapide },
};

/** Apparition par le haut (8 px). */
export const varianteFonduBas: Variants = {
  cache: { opacity: 0, y: -DEPLACEMENT_SUBTIL },
  visible: { opacity: 1, y: 0, transition: transitionStandard },
  sortie: { opacity: 0, y: -4, transition: transitionRapide },
};

/** Apparition par mise à l'échelle discrète (0.97 -> 1). */
export const varianteEchelle: Variants = {
  cache: { opacity: 0, scale: ECHELLE_MODALE },
  visible: { opacity: 1, scale: 1, transition: transitionStandard },
  sortie: { opacity: 0, scale: ECHELLE_MODALE, transition: transitionRapide },
};

/** Révélation de section au défilement. */
export const varianteSectionReveal: Variants = {
  cache: { opacity: 0, y: DEPLACEMENT_SECTION },
  visible: { opacity: 1, y: 0, transition: transitionSection },
};

/** Conteneur d'apparition échelonnée (55 ms entre enfants). */
export const varianteStaggerConteneur: Variants = {
  cache: {},
  visible: {
    transition: {
      staggerChildren: DELAI_STAGGER,
    },
  },
};

/** Élément enfant d'un conteneur échelonné. */
export const varianteStaggerElement: Variants = {
  cache: { opacity: 0, y: DEPLACEMENT_SUBTIL },
  visible: { opacity: 1, y: 0, transition: transitionStandard },
};

/** Voile d'arrière-plan des modales et tiroirs. */
export const varianteVoileModale: Variants = {
  ferme: { opacity: 0 },
  ouvert: { opacity: 1, transition: transitionRapide },
};

/** Panneaux de modales selon leur point d'ancrage. */
export const variantePanneauModale = {
  centre: {
    ferme: { opacity: 0, scale: ECHELLE_MODALE, y: 6 },
    ouvert: { opacity: 1, scale: 1, y: 0, transition: transitionStandard },
  },
  droite: {
    ferme: { x: "100%" },
    ouvert: { x: 0, transition: transitionPanneau },
  },
  bas: {
    ferme: { y: "100%" },
    ouvert: { y: 0, transition: transitionPanneau },
  },
} as const;

/** Menu déroulant / popover (apparition rapide et sortie nette). */
export const varianteMenuDeroulant: Variants = {
  ferme: { opacity: 0, scale: ECHELLE_MODALE, y: -4 },
  ouvert: { opacity: 1, scale: 1, y: 0, transition: transitionRapide },
};

export type DirectionGlissement = "haut" | "bas" | "gauche" | "droite";

/** Génère un variant directionnel léger (transform + opacity uniquement). */
export function creerVarianteGlissement(
  direction: DirectionGlissement,
  distance = DEPLACEMENT_SUBTIL,
): Variants {
  const decalage =
    direction === "haut"
      ? { y: distance }
      : direction === "bas"
        ? { y: -distance }
        : direction === "gauche"
          ? { x: distance }
          : { x: -distance };

  return {
    cache: { opacity: 0, ...decalage },
    visible: { opacity: 1, x: 0, y: 0, transition: transitionStandard },
    sortie: { opacity: 0, ...decalage, transition: transitionRapide },
  };
}
