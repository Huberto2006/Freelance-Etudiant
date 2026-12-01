"use client";

import { useSyncExternalStore } from "react";

const REQUETE = "(prefers-reduced-motion: reduce)";

function abonner(callback: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const media = window.matchMedia(REQUETE);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function lireEtat(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(REQUETE).matches;
}

function lireEtatServeur(): boolean {
  return false;
}

/**
 * Indique si l'utilisateur a activé `prefers-reduced-motion: reduce`.
 * Sûr pour SSR et hydratation Next.js (retourne `false` côté serveur).
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(abonner, lireEtat, lireEtatServeur);
}
