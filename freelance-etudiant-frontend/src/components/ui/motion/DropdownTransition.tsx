"use client";

import type { ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";

import {
  transitionRapide,
  transitionStandard,
} from "@/lib/animations/transitions";
import { varianteMenuDeroulant } from "@/lib/animations/variants";
import { MouvementLocal } from "./MouvementLocal";

const VARIANTES = {
  popover: varianteMenuDeroulant,
  glisse: {
    ferme: { opacity: 0, y: -8 },
    ouvert: { opacity: 1, y: 0, transition: transitionStandard },
  },
} as const;

/**
 * Transition d'ouverture et de fermeture pour menus déroulants, popovers
 * et tiroirs de navigation mobile, sans bloquer le focus ni la navigation.
 */
export function DropdownTransition({
  ouvert,
  variante = "popover",
  className,
  id,
  role,
  "aria-label": ariaLabel,
  style,
  children,
}: {
  ouvert: boolean;
  variante?: keyof typeof VARIANTES;
  className?: string;
  id?: string;
  role?: string;
  "aria-label"?: string;
  style?: React.CSSProperties;
  children: ReactNode;
}) {
  return (
    <MouvementLocal>
      <AnimatePresence>
        {ouvert && (
          <m.div
            id={id}
            role={role}
            aria-label={ariaLabel}
            style={style}
            className={className}
            initial="ferme"
            animate="ouvert"
            exit="ferme"
            variants={VARIANTES[variante]}
            transition={transitionRapide}
          >
            {children}
          </m.div>
        )}
      </AnimatePresence>
    </MouvementLocal>
  );
}
