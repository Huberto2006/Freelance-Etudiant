"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import { LayoutGroup } from "motion/react";
import * as m from "motion/react-m";
import { useId } from "react";
import { useTranslations } from "next-intl";

import { MouvementLocal } from "@/components/ui/motion/MouvementLocal";
import { transitionRessortDoux } from "@/lib/animations/transitions";

export interface OngletSousMenu {
  /** Valeur de filtre locale (onglets gérés côté client) OU href (liens). */
  valeur: string;
  label: string;
  /** Compteur optionnel affiché dans l'onglet. */
  compte?: number;
}

/**
 * Sous-navigation de catégorie : distingue visuellement les sous-menus
 * (filtres de données) de la navigation principale (Navbar/Sidebar).
 *
 * Style volontairement différent : pilules compactes, alignées sur la palette
 * existante (ocre/ink/paper), avec transition fluide de la pilule active.
 */
export function SousNavigation({
  onglets,
  actif,
  onChanger,
}: {
  onglets: OngletSousMenu[];
  /** Onglet actif (valeur). */
  actif: string;
  /** Sélection d'un onglet (filtrage client-side). */
  onChanger: (valeur: string) => void;
}) {
  const t = useTranslations("extras.shared");
  const groupeId = useId();

  return (
    <MouvementLocal>
      <LayoutGroup id={groupeId}>
        <nav
          aria-label={t("categoryFilters")}
          className="
            -mx-1 mb-6 flex px-1 gap-2 overflow-x-auto pb-1
            [scrollbar-width:thin]
          "
        >
          {onglets.map((onglet) => {
            const estActif = onglet.valeur === actif;
            return (
              <button
                key={onglet.valeur}
                type="button"
                onClick={() => onChanger(onglet.valeur)}
                aria-current={estActif ? "true" : undefined}
                className={clsx(
                  "relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5",
                  "text-xs font-medium transition-colors duration-150",
                  estActif
                    ? "border-ink text-paper-light"
                    : "border-ink/20 bg-paper text-ink-soft hover:border-ink/50 hover:text-ink",
                )}
              >
                {estActif && (
                  <m.span
                    layoutId="sous-nav-pilule"
                    aria-hidden="true"
                    transition={transitionRessortDoux}
                    className="absolute inset-0 rounded-full bg-ink"
                  />
                )}
                <span className="relative z-10">{onglet.label}</span>
                {onglet.compte !== undefined && (
                  <span
                    className={clsx(
                      "relative z-10 rounded-full px-1.5 py-px text-[0.65rem] leading-none tabular-nums",
                      estActif
                        ? "bg-paper-light/20 text-paper-light"
                        : "bg-ink/10 text-ink-soft",
                    )}
                  >
                    {onglet.compte}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </LayoutGroup>
    </MouvementLocal>
  );
}

/**
 * Variante lien (next/link) pour sous-menus qui correspondent à des
 * routes réelles plutôt qu'à des filtres locaux.
 */
export function SousNavigationLiens({
  liens,
}: {
  liens: { href: string; label: string; compte?: number }[];
}) {
  const t = useTranslations("extras.shared");
  const pathname = usePathname();
  const groupeId = useId();

  return (
    <MouvementLocal>
      <LayoutGroup id={groupeId}>
        <nav
          aria-label={t("subNav")}
          className="-mx-1 mb-6 flex px-1 gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]"
        >
          {liens.map((lien) => {
            const estActif = pathname === lien.href;
            return (
              <Link
                key={lien.href}
                href={lien.href}
                aria-current={estActif ? "page" : undefined}
                className={clsx(
                  "relative inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5",
                  "text-xs font-medium transition-colors duration-150",
                  estActif
                    ? "border-ink text-paper-light"
                    : "border-ink/20 bg-paper text-ink-soft hover:border-ink/50 hover:text-ink",
                )}
              >
                {estActif && (
                  <m.span
                    layoutId="sous-nav-lien-pilule"
                    aria-hidden="true"
                    transition={transitionRessortDoux}
                    className="absolute inset-0 rounded-full bg-ink"
                  />
                )}
                <span className="relative z-10">{lien.label}</span>
                {lien.compte !== undefined && (
                  <span
                    className={clsx(
                      "relative z-10 rounded-full px-1.5 py-px text-[0.65rem] leading-none tabular-nums",
                      estActif
                        ? "bg-paper-light/20 text-paper-light"
                        : "bg-ink/10 text-ink-soft",
                    )}
                  >
                    {lien.compte}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </LayoutGroup>
    </MouvementLocal>
  );
}
