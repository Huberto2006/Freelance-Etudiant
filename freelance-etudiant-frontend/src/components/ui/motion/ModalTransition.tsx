"use client";

import type { HTMLAttributes, ReactNode, Ref } from "react";
import { AnimatePresence, useIsPresent } from "motion/react";
import * as m from "motion/react-m";

import {
  variantePanneauModale,
  varianteVoileModale,
} from "@/lib/animations/variants";
import { MouvementLocal } from "./MouvementLocal";

type VarianteModale = keyof typeof variantePanneauModale;

type AttributsDialogue = Pick<
  HTMLAttributes<HTMLDivElement>,
  | "role"
  | "aria-modal"
  | "aria-label"
  | "aria-labelledby"
  | "aria-describedby"
  | "aria-busy"
>;

type Proprietes = AttributsDialogue & {
  ouvert: boolean;
  /** Classes du fond (position fixed, couleur du voile, alignement). */
  classeFond: string;
  classePanneau?: string;
  /** `centre` : dialogue. `droite` : panneau latéral. `bas` : feuille mobile. */
  variante?: VarianteModale;
  refPanneau?: Ref<HTMLDivElement>;
  surClicFond?: () => void;
  children: ReactNode;
};

/**
 * Entrée et SORTIE d'un dialogue, panneau latéral ou feuille mobile.
 * Le contenu reste monté le temps de la sortie avec ses dernières propriétés.
 */
export function ModalTransition({ ouvert, ...reste }: Proprietes) {
  return (
    <MouvementLocal>
      <AnimatePresence>{ouvert && <Dialogue {...reste} />}</AnimatePresence>
    </MouvementLocal>
  );
}

function Dialogue({
  classeFond,
  classePanneau,
  variante = "centre",
  refPanneau,
  surClicFond,
  children,
  ...attributs
}: Omit<Proprietes, "ouvert">) {
  // Pendant la sortie, le contenu est inerte : un second clic sur « Confirmer »
  // ne peut pas relancer l'action déjà validée.
  const present = useIsPresent();

  return (
    <m.div
      {...attributs}
      inert={!present}
      className={classeFond}
      onClick={(event) => {
        // Seul un clic sur le fond lui-même ferme le dialogue.
        if (event.target === event.currentTarget) surClicFond?.();
      }}
      initial="ferme"
      animate="ouvert"
      exit="ferme"
      variants={varianteVoileModale}
    >
      <m.div
        ref={refPanneau}
        className={classePanneau}
        variants={variantePanneauModale[variante]}
      >
        {children}
      </m.div>
    </m.div>
  );
}
