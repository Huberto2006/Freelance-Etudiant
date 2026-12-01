"use client";

import { useState } from "react";
import { BriefcaseBusiness, ShoppingBag } from "lucide-react";
import { useTranslations } from "next-intl";

import { useConfirmation } from "@/components/ui/ConfirmDialog";
import { Button } from "@/components/ui/Button";
import { DataTable, type ColonneDataTable } from "@/components/ui/data-table";
import { NoticeCard, PageHeader } from "@/components/ui/Notice";
import { FadeIn } from "@/components/ui/motion/FadeIn";
import { DashboardSection } from "@/features/tableau-de-bord/components/DashboardSection";
import { useFormats } from "@/i18n/use-formats";
import { api, ApiError } from "@/lib/api";
import { useApiList } from "@/hooks/useApiList";
import { useToast } from "@/components/ui/Toast";
import type { Mission } from "@/types/missions";
import type { ServiceOffert } from "@/types/services";

export type TypeCatalogueAdmin = "missions" | "services";

const TAILLE_PAGE_CATALOGUE = 100;

type LigneCatalogue = {
  id: string;
  estModere: boolean;
  titre: string;
  description: string;
  auteur: string;
  categorie: string;
  montant: number | string;
  dateCreation: string;
};

async function chargerToutesLesPages<T>(chemin: string): Promise<T[]> {
  const resultats: T[] = [];
  let page = 1;
  let lignes: T[];
  do {
    lignes = await api.get<T[]>(chemin + "?limite=" + TAILLE_PAGE_CATALOGUE + "&page=" + page);
    resultats.push(...lignes);
    page += 1;
  } while (lignes.length === TAILLE_PAGE_CATALOGUE);
  return resultats;
}

export function AdminCatalogueModeration({ type }: { type: TypeCatalogueAdmin }) {
  const t = useTranslations("admin.moderation");
  const { argent, dateCourte } = useFormats();
  const { confirmer, dialogueConfirmation } = useConfirmation();
  const toast = useToast();
  const [enCours, setEnCours] = useState<string | null>(null);

  const charger = async (): Promise<LigneCatalogue[]> => {
    if (type === "missions") {
      const missions = await chargerToutesLesPages<Mission>("/admin/moderation/missions");
      return missions.map((mission) => ({
        id: mission.id,
        estModere: mission.estModere ?? true,
        titre: mission.titre,
        description: mission.description,
        auteur: mission.client?.utilisateur?.nom ?? mission.client?.nomEntreprise ?? "—",
        categorie: mission.categorie,
        montant: mission.budget,
        dateCreation: mission.dateCreation,
      }));
    }

    const services = await chargerToutesLesPages<ServiceOffert>("/admin/moderation/services");
    return services.map((service) => ({
      id: service.id,
      estModere: service.estModere ?? true,
      titre: service.titre,
      description: service.description,
      auteur: service.etudiant?.utilisateur?.nom ?? "—",
      categorie: service.categorie,
      montant: service.prix,
      dateCreation: service.dateCreation,
    }));
  };

  const { donnees, chargement, erreur, recharger } = useApiList(charger, [type]);
  const lignes = donnees ?? [];
  const titre = t(type === "missions" ? "missionsTitle" : "servicesTitle");
  const icone = type === "missions" ? BriefcaseBusiness : ShoppingBag;

  async function changerModeration(ligne: LigneCatalogue, approuver: boolean) {
    const action = approuver ? "approuver" : "rejeter";
    const cleConfirmation = approuver ? "confirmApprove" : type === "missions" ? "confirmMission" : "confirmService";
    if (!(await confirmer({
      titre: t(cleConfirmation, { titre: ligne.titre }),
      libelleConfirmer: t(approuver ? "approve" : "remove"),
    }))) {
      return;
    }

    setEnCours(ligne.id);
    try {
      await api.patch(`/admin/${type}/${ligne.id}/${action}`, {});
      toast.succes(
        t(
          approuver
            ? type === "missions" ? "missionApproved" : "serviceApproved"
            : type === "missions" ? "missionRemoved" : "serviceRemoved",
        ),
      );
      await recharger();
    } catch (error) {
      toast.erreur(
        t("genericError"),
        error instanceof ApiError ? error.message : undefined,
      );
    } finally {
      setEnCours(null);
    }
  }

  const colonnes: ColonneDataTable<LigneCatalogue>[] = [
    {
      id: "contenu",
      entete: t("colContent"),
      valeurTri: (ligne) => ligne.titre,
      texteRecherche: (ligne) => `${ligne.titre} ${ligne.description}`,
      classeCellule: "min-w-64",
      cellule: (ligne) => (
        <div>
          <p className="font-display font-medium text-ink">{ligne.titre}</p>
          <p className="mt-1 line-clamp-2 max-w-2xl text-xs leading-relaxed text-ink-soft">
            {ligne.description}
          </p>
        </div>
      ),
    },
    {
      id: "auteur",
      entete: t("colAuthor"),
      valeurTri: (ligne) => ligne.auteur,
      texteRecherche: (ligne) => ligne.auteur,
      cellule: (ligne) => ligne.auteur,
    },
    {
      id: "categorie",
      entete: t("colCategory"),
      valeurTri: (ligne) => ligne.categorie,
      texteRecherche: (ligne) => ligne.categorie,
      cellule: (ligne) => ligne.categorie,
    },
    {
      id: "montant",
      entete: t("colAmount"),
      alignement: "droite",
      valeurTri: (ligne) => Number(ligne.montant),
      cellule: (ligne) => <span className="tabular-nums">{argent(ligne.montant)}</span>,
    },
    {
      id: "date",
      entete: t("colDate"),
      masquerSous: "md",
      valeurTri: (ligne) => new Date(ligne.dateCreation),
      classeCellule: "whitespace-nowrap text-xs tabular-nums text-ink-soft",
      cellule: (ligne) => dateCourte(ligne.dateCreation),
    },
    {
      id: "statut",
      entete: t("colStatus"),
      cellule: (ligne) => (
        <span className={ligne.estModere ? "text-success" : "text-ink-soft"}>
          {t(ligne.estModere ? "approved" : "hidden")}
        </span>
      ),
    },
    {
      id: "actions",
      entete: "",
      alignement: "droite",
      cellule: (ligne) => (
        <div className="flex justify-end gap-2">
          {!ligne.estModere && (
            <Button
              size="sm"
              variant="secondary"
              disabled={enCours !== null}
              loading={enCours === ligne.id}
              onClick={() => void changerModeration(ligne, true)}
            >
              {t("approve")}
            </Button>
          )}
          {ligne.estModere && (
            <Button
              size="sm"
              variant="danger-ghost"
              disabled={enCours !== null}
              loading={enCours === ligne.id}
              onClick={() => void changerModeration(ligne, false)}
            >
              {t("remove")}
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        icon={icone}
        eyebrow={t("eyebrow")}
        title={titre}
      />
      <FadeIn variante="fondu">
        <DashboardSection titre={titre} icone={icone} className="mt-6">
          <NoticeCard className="mb-4">
            <p className="text-sm text-ink-soft">
              {t(type === "missions" ? "missionsDescription" : "servicesDescription")}
            </p>
          </NoticeCard>
          <DataTable
            lignes={lignes}
            colonnes={colonnes}
            cleLigne={(ligne) => ligne.id}
            legende={titre}
            chargement={chargement}
            erreur={erreur}
            onReessayer={() => void recharger()}
            reessaiEnCours={chargement}
            iconeVide={icone}
            messageVide={t(type === "missions" ? "missionsEmpty" : "servicesEmpty")}
            messageAucunResultat={t("noResults")}
            placeholderRecherche={t(type === "missions" ? "searchMissions" : "searchServices")}
            libelleRecherche={t(type === "missions" ? "searchMissions" : "searchServices")}
          />
        </DashboardSection>
      </FadeIn>
      {dialogueConfirmation}
    </div>
  );
}
