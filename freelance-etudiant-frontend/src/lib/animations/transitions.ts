import type { Transition } from "motion/react";

import {
  COURBE_DOUCE,
  COURBE_EMPHASE,
  DUREE_BASE,
  DUREE_LENTE,
  DUREE_RAPIDE,
  DUREE_SECTION,
} from "./config";

/** Transition courte pour les contrôles, popovers et menus (150 ms). */
export const transitionRapide: Transition = {
  duration: DUREE_RAPIDE,
  ease: COURBE_DOUCE,
};

/** Transition standard pour les modales et apparitions courantes (220 ms). */
export const transitionStandard: Transition = {
  duration: DUREE_BASE,
  ease: COURBE_DOUCE,
};

/** Transition pour les panneaux latéraux et feuilles mobiles (320 ms). */
export const transitionPanneau: Transition = {
  duration: DUREE_LENTE,
  ease: COURBE_DOUCE,
};

/** Transition douce pour les sections et grandes cartes (420 ms). */
export const transitionSection: Transition = {
  duration: DUREE_SECTION,
  ease: COURBE_EMPHASE,
};

/** Ressort discret pour les indicateurs partagés (`layoutId`), sans rebond excessif. */
export const transitionRessortDoux: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 36,
  mass: 0.8,
};

/** Transition instantanée lorsque `prefers-reduced-motion` est actif. */
export const transitionInstant: Transition = {
  duration: 0,
};
