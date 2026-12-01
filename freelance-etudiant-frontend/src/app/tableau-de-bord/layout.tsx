"use client";

import { ChargementPage } from "@/components/ui/Notice";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { usePathname } from "next/navigation";

import { useAuth } from "@/lib/auth-context";
import type { Role } from "@/types/utilisateurs";
import { Navbar } from "@/components/layout/Navbar";
import { Sidebar } from "@/components/layout/Sidebar";
import { Breadcrumb } from "@/components/navigation/Breadcrumb";

const ROUTES_PAR_ROLE: { prefixe: string; role: Role }[] = [
  { prefixe: "/tableau-de-bord/admin", role: "admin" },
  { prefixe: "/tableau-de-bord/amis", role: "etudiant" },
  { prefixe: "/tableau-de-bord/candidatures", role: "etudiant" },
  { prefixe: "/tableau-de-bord/groupes", role: "etudiant" },
  { prefixe: "/tableau-de-bord/mes-services", role: "etudiant" },
  { prefixe: "/tableau-de-bord/parametres/paiements", role: "etudiant" },
  { prefixe: "/tableau-de-bord/mes-missions", role: "client" },
  {
    prefixe: "/tableau-de-bord/parametres/moyens-paiement-client",
    role: "client",
  },
];

function roleRequisPourRoute(pathname: string): Role | null {
  return (
    ROUTES_PAR_ROLE.find(
      ({ prefixe }) => pathname === prefixe || pathname.startsWith(prefixe + "/"),
    )?.role ?? null
  );
}

export default function TableauDeBordLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const tc = useTranslations("common");
  const { utilisateur, chargement } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const roleRequis = roleRequisPourRoute(pathname);
  const routeInterdite = Boolean(
    utilisateur && roleRequis && utilisateur.role !== roleRequis,
  );
  const estPageMessages =
    pathname === "/tableau-de-bord/messages";

  /*
   * ==========================================================
   * DRAWER MOBILE DE LA SIDEBAR
   * ==========================================================
   */

  const [mobileSidebarOpen, setMobileSidebarOpen] =
    useState(false);

  /*
   * ==========================================================
   * PROTECTION DU DASHBOARD
   * ==========================================================
   */

  useEffect(() => {
    if (!chargement && !utilisateur) {
      router.replace("/connexion");
    }
  }, [chargement, utilisateur, router]);

  /*
   * Compte Google tout juste cree : le role etudiant/client doit d'abord
   * etre choisi (le backend refuse de toute facon les routes metier).
   */
  useEffect(() => {
    if (!chargement && utilisateur?.role === "a_definir") {
      router.replace("/choix-role");
      return;
    }

    if (!chargement && utilisateur && roleRequis && utilisateur.role !== roleRequis) {
      router.replace("/tableau-de-bord");
    }
  }, [chargement, utilisateur, pathname, roleRequis, router]);

  /*
   * ==========================================================
   * QUESTIONNAIRE DE COMPLÉTION DE PROFIL (ÉTAPE G)
   * ==========================================================
   * Le questionnaire est facultatif : un profil étudiant incomplet ne
   * doit JAMAIS empêcher l'accès au dashboard. `completionProfil` reste
   * chargé par AuthProvider et sert uniquement à la bannière
   * ProfilCompletion (incitation), pas à un blocage de route ici.
   */

  /*
   * ==========================================================
   * FERMETURE AUTOMATIQUE DU DRAWER MOBILE
   * ==========================================================
   */

  useEffect(() => {
    const mediaQuery = window.matchMedia(
      "(min-width: 1024px)",
    );

    function handleChange(event: MediaQueryListEvent) {
      if (event.matches) {
        setMobileSidebarOpen(false);
      }
    }

    mediaQuery.addEventListener(
      "change",
      handleChange,
    );

    return () => {
      mediaQuery.removeEventListener(
        "change",
        handleChange,
      );
    };
  }, []);

  /*
   * ==========================================================
   * CHARGEMENT
   * ==========================================================
   */

  if (
    chargement ||
    !utilisateur ||
    utilisateur.role === "a_definir" ||
    routeInterdite
  ) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-paper px-5">
        <ChargementPage libelle={tc("states.loading")} />
      </div>
    );
  }

  /*
   * ==========================================================
   * LAYOUT GLOBAL
   * ==========================================================
   *
   * IMPORTANT :
   * --sidebar-width est géré directement par Sidebar.tsx.
   *
   * Sidebar ouverte  => 260px
   * Sidebar réduite  => 76px
   *
   * Il ne faut PAS redéfinir --sidebar-width ici avec
   * un style inline, sinon la valeur provenant de Sidebar
   * ne peut pas modifier la marge du contenu.
   */

  return (
    <div
      className={
        estPageMessages
          ? "h-[calc(100dvh-4rem)] overflow-hidden bg-paper"
          : "bg-paper"
      }
    >
      {/* =====================================================
          SIDEBAR
          ===================================================== */}

      <Sidebar
        mobileOpen={mobileSidebarOpen}
        onMobileClose={() =>
          setMobileSidebarOpen(false)
        }
      />

      {/* =====================================================
          ZONE PRINCIPALE
          ===================================================== */}

      <div
        className="
          transition-[margin-left]
          duration-200
          ease-in-out
          lg:ml-[var(--sidebar-width)]
        "
      >
        {/* ===================================================
            NAVBAR
            =================================================== */}

        <Navbar
          hasSidebar
          onMenuClick={() =>
            setMobileSidebarOpen(true)
          }
        />

        {/* ===================================================
            CONTENU
            =================================================== */}

        <div
          className={`
            mx-auto
            w-full
            max-w-[90rem]
            px-4
            py-6
            md:px-6
            md:py-7

            ${
              estPageMessages
                ? "h-full min-h-0 overflow-hidden"
                : ""
            }
          `}
        >
          <Breadcrumb scope="dashboard" />
          {children}
        </div>
      </div>
    </div>
  );
}