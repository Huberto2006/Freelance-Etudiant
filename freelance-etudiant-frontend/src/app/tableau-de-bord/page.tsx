"use client";

import { useConfirmation } from "@/components/ui/ConfirmDialog";
import { StaggerContainer } from "@/components/ui/motion/StaggerContainer";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Banknote,
  BriefcaseBusiness,
  ClipboardList,
  Clock,
  Package,
  Send,
  ShieldAlert,
  TrendingUp,
  User,
  Users,
  Wallet,
  Zap,
} from "lucide-react";

import { useAuth } from "@/lib/auth-context";
import { api, ApiError } from "@/lib/api";
import type { Candidature } from "@/types/candidatures";
import type { Livraison } from "@/types/livraisons";
import type { Mission } from "@/types/missions";
import type { NotificationItem } from "@/types/notifications";
import type { Transaction } from "@/types/paiements";
import type { Signalement } from "@/types/signalements";
import type { Utilisateur } from "@/types/utilisateurs";
import { useTranslations } from "next-intl";
import { useFormats } from "@/i18n/use-formats";
import { useLabels } from "@/i18n/use-labels";
import { useOptionLabels } from "@/i18n/use-option-labels";
import { calculerCompletionProfil, versNombre } from "@/features/tableau-de-bord/utils/dashboard";
import type { ActionUrgente, EtatSection, Traducteur } from "@/features/tableau-de-bord/utils/dashboard";
import {
  activiteDepuisNotifications,
  activitePlateformeAdmin,
  construireProjetsClient,
  construireProjetsEtudiant,
} from "@/features/tableau-de-bord/utils/dashboard-activite";
import {
  construireActionsClient,
  construireActionsEtudiant,
  construireActionsRapidesClient,
} from "@/features/tableau-de-bord/utils/dashboard-actions";

import { Button } from "@/components/ui/Button";
import {
  NoticeCard,
  StampBadge,
  StatCard,
  Tag,
  ChargementPage,
} from "@/components/ui/Notice";
import {
  AnneauRepartition,
  BarreMensuelle,
  JaugeCirculaire,
} from "@/features/tableau-de-bord/components/Charts";
import { Skeleton, SkeletonCarte, SkeletonListe } from "@/components/ui/Skeleton";

import { ActiviteRecente } from "@/features/tableau-de-bord/components/ActiviteRecente";
import { CandidaturesAExaminer } from "@/features/tableau-de-bord/components/CandidaturesAExaminer";
import { DashboardActions } from "@/features/tableau-de-bord/components/DashboardActions";
import { DashboardHeader } from "@/features/tableau-de-bord/components/DashboardHeader";
import {
  DashboardSection,
  ErreurSection,
} from "@/features/tableau-de-bord/components/DashboardSection";
import { ProfilCompletion } from "@/features/tableau-de-bord/components/ProfilCompletion";
import { ProjetsEnCours } from "@/features/tableau-de-bord/components/ProjetsEnCours";
import { RecommendedMissions } from "@/features/tableau-de-bord/components/RecommendedMissions";

// ============================================================
// CONTRATS DES DONNÉES (formes exactes renvoyées par l'API)
// ============================================================

interface StatsAdmin {
  nombreInscrits: {
    etudiants: number;
    clients: number;
    administrateurs?: number;
    aDefinir?: number;
    total: number;
  };
  volumeAffairesGlobal: number;
  repartitionMissionsParCategorie: {
    categorie: string;
    total: number;
  }[];
  missions: {
    total: number;
    terminees: number;
    parStatut?: Record<string, number>;
  };
  transactions?: {
    total: number;
    parStatut?: Record<string, number>;
    montantsParStatut?: Record<string, number>;
    montantConfirme?: number;
    montantLibere?: number;
  };
  candidatures?: {
    total: number;
    parStatut: Record<string, number>;
  };
  livraisons?: {
    total: number;
    parStatut: Record<string, number>;
  };
}

interface StatsEtudiant {
  revenusMensuels: {
    mois: string;
    revenu: number;
  }[];
  tauxAcceptationCandidatures: number;
  missionsEnCours: number;
  missionsTerminees: number;
  revenus: {
    confirmes: number;
    liberes: number;
    total: number;
  };
  totalCandidatures: number;
}

interface StatsClient {
  missionsPubliees: number;
  candidaturesRecues: number;
  commandes: {
    enCours: number;
    terminees: number;
    total: number;
  };
  depenses: {
    confirmees: number;
    liberees: number;
    total: number;
  };
  depensesMensuelles: {
    mois: string;
    montant: number;
  }[];
}

interface DonneesEtudiant {
  stats: EtatSection<StatsEtudiant>;
  candidatures: EtatSection<Candidature[]>;
  livraisons: EtatSection<Livraison[]>;
  paiements: EtatSection<Transaction[]>;
  notifications: EtatSection<NotificationItem[]>;
}

interface DonneesClient {
  stats: EtatSection<StatsClient>;
  missions: EtatSection<Mission[]>;
  candidatures: EtatSection<Candidature[]>;
  livraisons: EtatSection<Livraison[]>;
  paiements: EtatSection<Transaction[]>;
  notifications: EtatSection<NotificationItem[]>;
}

interface DonneesAdmin {
  stats: EtatSection<StatsAdmin>;
  signalements: EtatSection<Signalement[]>;
  paiements: EtatSection<Transaction[]>;
  utilisateurs: EtatSection<Utilisateur[]>;
}

type ErreurSuppressionActivite =
  | { type: "element"; id: string; message: string }
  | { type: "tout"; message: string };

/**
 * Charge une section en isolant les erreurs : une panne d'un endpoint
 * renvoie un état « erreur » sans interrompre les autres sections.
 */
async function chargerSection<T>(chemin: string): Promise<EtatSection<T>> {
  try {
    const donnees = await api.get<T>(chemin);
    return { statut: "succes", donnees };
  } catch (error) {
    console.error(`Erreur lors du chargement de ${chemin} :`, error);
    return { statut: "erreur" };
  }
}

// ============================================================
// PAGE : TABLEAU DE BORD (vue synthétique et actions importantes)
// ============================================================

export default function TableauDeBordVueEnsemble() {
  const { utilisateur, chargement: chargementAuth } = useAuth();
  const t = useTranslations("dashboardPages.overview");

  const role = utilisateur?.role;

  const [chargement, setChargement] = useState(true);
  const [tentative, setTentative] = useState(0);
  const [donneesEtudiant, setDonneesEtudiant] =
    useState<DonneesEtudiant | null>(null);
  const [donneesClient, setDonneesClient] =
    useState<DonneesClient | null>(null);
  const [donneesAdmin, setDonneesAdmin] = useState<DonneesAdmin | null>(null);

  useEffect(() => {
    if (chargementAuth || !utilisateur || !role) {
      return;
    }

    let actif = false;
    const timer = window.setTimeout(() => {
      actif = true;
      void charger();
    }, 0);

    async function charger() {
      setChargement(true);

      // Les appels sont lancés en parallèle et chargent uniquement les
      // données nécessaires au rôle connecté.
      if (role === "etudiant") {
        const [stats, candidatures, livraisons, paiements, notifications] =
          await Promise.all([
            chargerSection<StatsEtudiant>("/statistiques/etudiant/me"),
            chargerSection<Candidature[]>("/candidatures/me"),
            chargerSection<Livraison[]>("/livraisons/me"),
            chargerSection<Transaction[]>("/paiements/recus"),
            chargerSection<NotificationItem[]>("/notifications"),
          ]);

        if (!actif) return;
        setDonneesEtudiant({
          stats,
          candidatures,
          livraisons,
          paiements,
          notifications,
        });
        setDonneesClient(null);
        setDonneesAdmin(null);
      } else if (role === "client") {
        const [stats, missions, candidatures, livraisons, paiements, notifications] =
          await Promise.all([
            chargerSection<StatsClient>("/statistiques/client/me"),
            chargerSection<Mission[]>("/missions/me/mes-missions"),
            chargerSection<Candidature[]>("/candidatures/client"),
            chargerSection<Livraison[]>("/livraisons/client/toutes"),
            chargerSection<Transaction[]>("/paiements/me"),
            chargerSection<NotificationItem[]>("/notifications"),
          ]);

        if (!actif) return;
        setDonneesClient({
          stats,
          missions,
          candidatures,
          livraisons,
          paiements,
          notifications,
        });
        setDonneesEtudiant(null);
        setDonneesAdmin(null);
      } else {
        const [stats, signalements, paiements, utilisateurs] =
          await Promise.all([
            chargerSection<StatsAdmin>("/statistiques/admin"),
            chargerSection<Signalement[]>("/signalements"),
            chargerSection<Transaction[]>("/paiements"),
            chargerSection<Utilisateur[]>("/admin/utilisateurs"),
          ]);

        if (!actif) return;
        setDonneesAdmin({ stats, signalements, paiements, utilisateurs });
        setDonneesEtudiant(null);
        setDonneesClient(null);
      }

      if (actif) {
        setChargement(false);
      }
    }

    return () => {
      actif = false;
      window.clearTimeout(timer);
    };
  }, [chargementAuth, utilisateur, role, tentative]);

  // Authentification encore en cours
  if (chargementAuth) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <ChargementPage libelle={t("loadingAccount")} />
      </div>
    );
  }

  // Pas connecté : le layout gère la redirection
  if (!utilisateur || !role) {
    return null;
  }

  // Données en cours de chargement (ou rôle sans données chargées)
  if (
    chargement ||
    (donneesEtudiant === null &&
      donneesClient === null &&
      donneesAdmin === null)
  ) {
    return <ChargementDashboard />;
  }

  return (
    <div>
      {role === "etudiant" && donneesEtudiant && (
        <VueEtudiant
          utilisateur={utilisateur}
          donnees={donneesEtudiant}
          onReessayer={() => setTentative((n) => n + 1)}
        />
      )}

      {role === "client" && donneesClient && (
        <VueClient
          utilisateur={utilisateur}
          donnees={donneesClient}
          onReessayer={() => setTentative((n) => n + 1)}
        />
      )}

      {role === "admin" && donneesAdmin && (
        <VueAdmin
          utilisateur={utilisateur}
          donnees={donneesAdmin}
          onReessayer={() => setTentative((n) => n + 1)}
        />
      )}
    </div>
  );
}

/** Squelette complet du tableau de bord pendant le premier chargement. */
function ChargementDashboard() {
  const t = useTranslations("dashboardPages.overview");
  return (
    <div role="status" aria-label={t("loadingDashboard")}>
      <div className="mb-7 flex items-center gap-4">
        <Skeleton rond className="h-14 w-14" />

        <div className="flex-1">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="mt-2 h-7 w-60" />
          <Skeleton className="mt-2 h-3 w-48" />
        </div>
      </div>

      <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SkeletonCarte />
        <SkeletonCarte className="hidden sm:flex" />
        <SkeletonCarte className="hidden sm:flex" />
        <SkeletonCarte className="hidden lg:flex" />
      </StaggerContainer>

      <SkeletonListe nombre={3} className="mt-8" />
    </div>
  );
}

// ============================================================
// VUE ÉTUDIANT
// ============================================================

function VueEtudiant({
  utilisateur,
  donnees,
  onReessayer,
}: {
  utilisateur: Utilisateur;
  donnees: DonneesEtudiant;
  onReessayer: () => void;
}) {
  const t = useTranslations("dashboardPages.overview");
  const { confirmer, dialogueConfirmation } = useConfirmation();
  const tl = useTranslations(
    "dashboardPages.dashboardLib",
  ) as unknown as Traducteur;
  const {
    argent: formatArgent,
    dateCourte: formatDateCourte,
  } = useFormats();
  const stats =
    donnees.stats.statut === "succes"
      ? donnees.stats.donnees ?? null
      : null;
  const candidatures =
    donnees.candidatures.statut === "succes"
      ? donnees.candidatures.donnees ?? []
      : null;
  const livraisons =
    donnees.livraisons.statut === "succes"
      ? donnees.livraisons.donnees ?? []
      : null;
  const paiements =
    donnees.paiements.statut === "succes"
      ? donnees.paiements.donnees ?? []
      : null;
  const notifications =
    donnees.notifications.statut === "succes"
      ? donnees.notifications.donnees ?? []
      : null;

  const actions =
    candidatures !== null && livraisons !== null && notifications !== null
      ? construireActionsEtudiant({
          candidatures,
          livraisons,
          notifications,
          t: tl,
          formatDate: formatDateCourte,
        })
      : [];

  const projets =
    candidatures !== null && livraisons !== null
      ? construireProjetsEtudiant({ candidatures, livraisons, t: tl })
      : [];

  const activite =
    notifications !== null ? activiteDepuisNotifications(notifications, tl) : [];

  const completion = calculerCompletionProfil(utilisateur);

  const missionsExcluesIds = (candidatures ?? []).map(
    (candidature) => candidature.missionId,
  );

  const totalRevenusLiberes = stats?.revenus.liberes ?? null;

  const totalEnAttente = paiements
    ? paiements
        .filter((paiement) => paiement.statut === "en_attente")
        .reduce((somme, paiement) => somme + versNombre(paiement.montant), 0)
    : null;

  const livraisonsEnAttente = livraisons
    ? livraisons.filter((livraison) => livraison.statut === "en_attente")
        .length
    : null;

  const livraisonsCorrection = livraisons
    ? livraisons.filter((livraison) => livraison.statut === "correction_demandee")
        .length
    : null;

  const profil = utilisateur.profilEtudiant;

  // ============================================================
  // SUPPRESSION D'ACTIVITÉ (notifications de l'utilisateur)
  // L'activité récente est dérivée des notifications réelles :
  // supprimer une activité = supprimer la notification correspondante
  // (endpoint DELETE /notifications/:id, permissions vérifiées côté
  // backend). Suppression optimiste avec annulation en cas d'échec.
  // ============================================================
  const [idsActiviteSupprimes, setIdsActiviteSupprimes] = useState<
    Set<string>
  >(new Set());
  const [suppressionEnCoursId, setSuppressionEnCoursId] = useState<
    string | null
  >(null);
  const [effacementEnCours, setEffacementEnCours] = useState(false);
  const [erreurSuppressionActivite, setErreurSuppressionActivite] =
    useState<ErreurSuppressionActivite | null>(null);

  const activiteFiltree = activite.filter(
    (evenement) => !idsActiviteSupprimes.has(evenement.id),
  );

  async function supprimerActivite(idEvenement: string) {
    setErreurSuppressionActivite(null);
    setSuppressionEnCoursId(idEvenement);

    // Optimiste : on retire immédiatement l'activité de la timeline.
    setIdsActiviteSupprimes((prev) => new Set(prev).add(idEvenement));

    try {
      await api.delete(`/notifications/${idEvenement}`);
    } catch (error) {
      console.error("Erreur lors de la suppression de l'activité :", error);
      // Échec : on restaure l'activité dans la timeline.
      setIdsActiviteSupprimes((prev) => {
        const suivant = new Set(prev);
        suivant.delete(idEvenement);
        return suivant;
      });
      setErreurSuppressionActivite({
        type: "element",
        id: idEvenement,
        message: error instanceof ApiError ? error.message : t("deleteActivityError"),
      });
    } finally {
      setSuppressionEnCoursId(null);
    }
  }

  async function toutEffacerActivite() {
    if (activiteFiltree.length === 0) return;

    if (!await confirmer({ titre: t("confirmClear") })) {
      return;
    }

    setErreurSuppressionActivite(null);
    setEffacementEnCours(true);
    const idsAffiches = activiteFiltree.map((e) => e.id);

    // Optimiste : toutes les activités affichées disparaissent.
    setIdsActiviteSupprimes((prev) => {
      const suivant = new Set(prev);
      for (const id of idsAffiches) suivant.add(id);
      return suivant;
    });

    try {
      await api.delete("/notifications/tout-supprimer");
    } catch (error) {
      console.error("Erreur lors de l'effacement de l'activité :", error);
      // Échec : on restaure l'état initial.
      setIdsActiviteSupprimes((prev) => {
        const suivant = new Set(prev);
        for (const id of idsAffiches) suivant.delete(id);
        return suivant;
      });
      setErreurSuppressionActivite({
        type: "tout",
        message: error instanceof ApiError ? error.message : t("clearActivityError"),
      });
    } finally {
      setEffacementEnCours(false);
    }
  }

  return (
    <div>
      <DashboardHeader
        utilisateur={utilisateur}
        sousTitre={t("subtitleStudent")}
      />

      {/* ==================== STATISTIQUES ==================== */}
      <section aria-label={t("yourStats")}>
        {donnees.stats.statut === "erreur" ? (
          <ErreurSection
            message={t("statsLoadError")}
            onReessayer={onReessayer}
          />
        ) : stats === null ? (
          <div
            role="status"
            aria-label={t("loadingStats")}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <SkeletonCarte />
            <SkeletonCarte className="hidden sm:flex" />
            <SkeletonCarte className="hidden sm:flex" />
            <SkeletonCarte className="hidden lg:flex" />
          </div>
        ) : (
          <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={Send}
              tone="ocre"
              label={t("applications")}
              value={stats.totalCandidatures}
              sublabel={t("acceptanceRate", {
                taux: stats.tauxAcceptationCandidatures,
              })}
            />

            <StatCard
              icon={BriefcaseBusiness}
              tone="ocre"
              label={t("ongoingMissions")}
              value={stats.missionsEnCours}
              sublabel={t("activeCollaborations")}
            />

            <StatCard
              icon={Package}
              tone="ink"
              label={t("deliveries")}
              value={livraisonsEnAttente ?? "—"}
              sublabel={
                livraisonsCorrection === null
                  ? undefined
                  : t("correctionsRequested", { count: livraisonsCorrection })
              }
            />

            <StatCard
              icon={Wallet}
              tone="ocre"
              label={t("releasedIncome")}
              value={
                totalRevenusLiberes !== null
                  ? formatArgent(totalRevenusLiberes)
                  : "—"
              }
              sublabel={
                totalEnAttente !== null && totalEnAttente > 0
                  ? t("pendingAmount", { montant: formatArgent(totalEnAttente) })
                  : undefined
              }
            />
          </StaggerContainer>
        )}
      </section>

      {/* ============ REVENUS & RÉPUTATION ============ */}
      {stats !== null && (
        <DashboardSection
          titre={t("incomeReputation")}
          icone={Banknote}
          className="mt-8"
        >
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <BarreMensuelle
                titre={t("incomeEvolution")}
                sous_titre={t("incomeEvolutionSub")}
                donnees={stats.revenusMensuels}
                cleValeur="revenu"
                cleLabel="mois"
                couleur="var(--color-ocre)"
                formatValeur={(v) =>
                  v >= 1000
                    ? `${Math.round(v / 1000)}k`
                    : String(Math.round(v))
                }
              />
            </div>

            <NoticeCard className="flex flex-col items-center justify-center gap-4 p-6">
              <StampBadge
                score={versNombre(profil?.scoreReputation)}
                size={90}
              />

              <div className="text-center">
                <p className="font-display text-lg font-medium">
                  {t("yourReputation")}
                </p>

                <p className="text-sm text-ink-soft">
                  {t("reputationSummary", {
                    note: versNombre(profil?.noteMoyenne).toFixed(1),
                    count: profil?.nombreMissionsTerminees ?? 0,
                  })}
                </p>
              </div>
            </NoticeCard>
          </div>
        </DashboardSection>
      )}

      {/* ============ À FAIRE MAINTENANT ============ */}
      <DashboardSection
        titre={t("todoNow")}
        icone={Zap}
        className="mt-8"
      >
        {candidatures !== null &&
        livraisons !== null &&
        notifications !== null ? (
          <DashboardActions actions={actions} />
        ) : [donnees.candidatures, donnees.livraisons, donnees.notifications].some(
            (section) => section.statut === "erreur",
          ) ? (
          <ErreurSection onReessayer={onReessayer} />
        ) : (
          <div role="status" aria-label={t("loadingActions")}>
            <SkeletonListe nombre={2} />
          </div>
        )}
      </DashboardSection>

      {/* ============ MISSIONS RECOMMANDÉES ============ */}
      <DashboardSection
        titre={t("recommendedMissions")}
        icone={TrendingUp}
        className="mt-8"
      >
        <RecommendedMissions missionsExcluesIds={missionsExcluesIds} />
      </DashboardSection>

      {/* ============ PROJETS EN COURS ============ */}
      <DashboardSection
        titre={t("myOngoingProjects")}
        icone={BriefcaseBusiness}
        className="mt-8"
        action={
          <Link
            href="/tableau-de-bord/livraisons"
            className="text-sm font-medium text-ocre-dark hover:underline"
            aria-label={t("allMyDeliveries")}
          >
            {t("allMyDeliveries")}
          </Link>
        }
      >
        {candidatures !== null && livraisons !== null ? (
          <ProjetsEnCours projets={projets} libelleInterlocuteur={t("clientLabel")} />
        ) : [donnees.candidatures, donnees.livraisons].some(
            (section) => section.statut === "erreur",
          ) ? (
          <ErreurSection onReessayer={onReessayer} />
        ) : (
          <div role="status" aria-label={t("loadingProjects")}>
            <SkeletonListe nombre={2} />
          </div>
        )}
      </DashboardSection>

      {/* ============ ACTIVITÉ RÉCENTE + PROFIL ============ */}
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <DashboardSection
            titre={t("recentActivity")}
            icone={Clock}
            className="h-full"
          >
            {notifications !== null ? (
              <>
                {erreurSuppressionActivite && (
                  <ErreurSection
                    message={erreurSuppressionActivite.message}
                    onReessayer={() => {
                      if (erreurSuppressionActivite.type === "tout") {
                        void toutEffacerActivite();
                      } else {
                        void supprimerActivite(erreurSuppressionActivite.id);
                      }
                    }}
                  />
                )}
                <ActiviteRecente
                  evenements={activiteFiltree}
                  onSupprimer={supprimerActivite}
                  suppressionEnCoursId={suppressionEnCoursId}
                  onToutEffacer={toutEffacerActivite}
                  effacementEnCours={effacementEnCours}
                />
              </>
            ) : donnees.notifications.statut === "erreur" ? (
              <ErreurSection
                message={t("activityLoadError")}
                onReessayer={onReessayer}
              />
            ) : (
              <div role="status" aria-label={t("loadingActivity")}>
                <SkeletonListe nombre={3} />
              </div>
            )}
          </DashboardSection>
        </div>

        <div>
          <DashboardSection titre={t("yourProfile")} icone={User} className="h-full">
            <ProfilCompletion completion={completion} />
          </DashboardSection>
        </div>
      </div>
      {dialogueConfirmation}
    </div>
  );
}

// ============================================================
// VUE CLIENT
// ============================================================

function VueClient({
  utilisateur,
  donnees,
  onReessayer,
}: {
  utilisateur: Utilisateur;
  donnees: DonneesClient;
  onReessayer: () => void;
}) {
  const t = useTranslations("dashboardPages.overview");
  const { confirmer, dialogueConfirmation } = useConfirmation();
  const tl = useTranslations(
    "dashboardPages.dashboardLib",
  ) as unknown as Traducteur;
  const {
    argent: formatArgent,
    dateCourte: formatDateCourte,
  } = useFormats();
  const { statutTransaction: libelleStatutTransaction } = useLabels();
  const stats =
    donnees.stats.statut === "succes" ? donnees.stats.donnees ?? null : null;
  const missions =
    donnees.missions.statut === "succes" ? donnees.missions.donnees ?? [] : null;
  const candidatures =
    donnees.candidatures.statut === "succes"
      ? donnees.candidatures.donnees ?? []
      : null;
  const livraisons =
    donnees.livraisons.statut === "succes"
      ? donnees.livraisons.donnees ?? []
      : null;
  const paiements =
    donnees.paiements.statut === "succes"
      ? donnees.paiements.donnees ?? []
      : null;
  const notifications =
    donnees.notifications.statut === "succes"
      ? donnees.notifications.donnees ?? []
      : null;

  const candidaturesEnAttente =
    candidatures?.filter((candidature) => candidature.statut === "en_attente") ??
    [];
  const livraisonsAValider =
    livraisons?.filter((livraison) => livraison.statut === "en_attente") ?? [];

  const depensesEngagees = stats?.depenses.total ?? null;

  const depensesEnAttente = paiements
    ? paiements
        .filter((paiement) => paiement.statut === "en_attente")
        .reduce((somme, paiement) => somme + versNombre(paiement.montant), 0)
    : null;

  const actionsRapides = construireActionsRapidesClient(tl);

  const actionsUrgentes =
    candidatures !== null && livraisons !== null && paiements !== null
      ? construireActionsClient({ candidatures, livraisons, paiements, t: tl })
      : [];

  const projets =
    missions !== null && candidatures !== null && livraisons !== null
      ? construireProjetsClient({ missions, candidatures, livraisons, t: tl })
      : [];

  const activite =
    notifications !== null ? activiteDepuisNotifications(notifications, tl) : [];

  const derniersPaiements = paiements ? paiements.slice(0, 3) : null;

  // ============================================================
  // SUPPRESSION D'ACTIVITÉ (notifications de l'utilisateur) —
  // même mécanisme que la vue étudiant : supprimer une activité
  // supprime la notification sous-jacente (permissions vérifiées
  // côté backend). Suppression optimiste avec annulation en cas
  // d'échec.
  // ============================================================
  const [idsActiviteSupprimes, setIdsActiviteSupprimes] = useState<
    Set<string>
  >(new Set());
  const [suppressionEnCoursId, setSuppressionEnCoursId] = useState<
    string | null
  >(null);
  const [effacementEnCours, setEffacementEnCours] = useState(false);
  const [erreurSuppressionActivite, setErreurSuppressionActivite] =
    useState<ErreurSuppressionActivite | null>(null);

  const activiteFiltree = activite.filter(
    (evenement) => !idsActiviteSupprimes.has(evenement.id),
  );

  async function supprimerActivite(idEvenement: string) {
    setErreurSuppressionActivite(null);
    setSuppressionEnCoursId(idEvenement);
    setIdsActiviteSupprimes((prev) => new Set(prev).add(idEvenement));

    try {
      await api.delete(`/notifications/${idEvenement}`);
    } catch (error) {
      console.error("Erreur lors de la suppression de l'activité :", error);
      setIdsActiviteSupprimes((prev) => {
        const suivant = new Set(prev);
        suivant.delete(idEvenement);
        return suivant;
      });
      setErreurSuppressionActivite({
        type: "element",
        id: idEvenement,
        message: error instanceof ApiError ? error.message : t("deleteActivityError"),
      });
    } finally {
      setSuppressionEnCoursId(null);
    }
  }

  async function toutEffacerActivite() {
    if (activiteFiltree.length === 0) return;

    if (!await confirmer({ titre: t("confirmClear") })) {
      return;
    }

    setErreurSuppressionActivite(null);
    setEffacementEnCours(true);
    const idsAffiches = activiteFiltree.map((e) => e.id);

    setIdsActiviteSupprimes((prev) => {
      const suivant = new Set(prev);
      for (const id of idsAffiches) suivant.add(id);
      return suivant;
    });

    try {
      await api.delete("/notifications/tout-supprimer");
    } catch (error) {
      console.error("Erreur lors de l'effacement de l'activité :", error);
      setIdsActiviteSupprimes((prev) => {
        const suivant = new Set(prev);
        for (const id of idsAffiches) suivant.delete(id);
        return suivant;
      });
      setErreurSuppressionActivite({
        type: "tout",
        message: error instanceof ApiError ? error.message : t("clearActivityError"),
      });
    } finally {
      setEffacementEnCours(false);
    }
  }

  return (
    <div>
      <DashboardHeader
        utilisateur={utilisateur}
        sousTitre={t("subtitleClient")}
      />

      {/* ==================== STATISTIQUES ==================== */}
      <section aria-label={t("projectsState")}>
        {stats === null ? (
          donnees.stats.statut === "erreur" ? (
            <ErreurSection
              message={t("statsLoadError")}
              onReessayer={onReessayer}
            />
          ) : (
            <div
              role="status"
              aria-label={t("loadingStats")}
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <SkeletonCarte />
              <SkeletonCarte className="hidden sm:flex" />
              <SkeletonCarte className="hidden sm:flex" />
              <SkeletonCarte className="hidden lg:flex" />
            </div>
          )
        ) : (
          <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={BriefcaseBusiness}
              tone="ocre"
              label={t("publishedMissions")}
              value={stats.missionsPubliees}
            />

            <StatCard
              icon={ClipboardList}
              tone="ocre"
              label={t("applicationsReceived")}
              value={stats.candidaturesRecues}
              sublabel={
                candidatures === null
                  ? undefined
                  : t("awaitingReview", { count: candidaturesEnAttente.length })
              }
            />

            <StatCard
              icon={Package}
              tone="ink"
              label={t("deliveriesToValidate")}
              value={livraisons === null ? "—" : livraisonsAValider.length}
              sublabel={livraisons === null ? undefined : t("submittedByStudents")}
            />

            <StatCard
              icon={Wallet}
              tone="ocre"
              label={t("committedSpending")}
              value={
                depensesEngagees !== null
                  ? formatArgent(depensesEngagees)
                  : "—"
              }
              sublabel={
                depensesEnAttente !== null && depensesEnAttente > 0
                  ? t("pendingVerification", {
                      montant: formatArgent(depensesEnAttente),
                    })
                  : undefined
              }
            />
          </StaggerContainer>
        )}
      </section>

      <DashboardSection
        titre={t("clientFinancialOverview")}
        icone={Banknote}
        className="mt-8"
      >
        {stats === null ? (
          donnees.stats.statut === "erreur" ? (
            <ErreurSection
              message={t("statsLoadError")}
              onReessayer={onReessayer}
            />
          ) : (
            <div role="status" aria-label={t("loadingStats")}>
              <SkeletonListe nombre={2} />
            </div>
          )
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <BarreMensuelle
                titre={t("spendingEvolution")}
                sous_titre={t("spendingEvolutionSub")}
                donnees={stats.depensesMensuelles}
                cleValeur="montant"
                cleLabel="mois"
                formatValeur={(valeur) =>
                  valeur >= 1000
                    ? `${Math.round(valeur / 1000)}k`
                    : String(Math.round(valeur))
                }
              />
            </div>
            <div>
              <AnneauRepartition
                titre={t("ordersByStatus")}
                donnees={[
                  { categorie: t("ordersOngoing"), total: stats.commandes.enCours },
                  { categorie: t("ordersCompleted"), total: stats.commandes.terminees },
                ]}
                cleValeur="total"
                cleLabel="categorie"
              />
            </div>
          </div>
        )}
      </DashboardSection>

      {/* ============ ACTIONS RAPIDES ============ */}
      <DashboardSection titre={t("quickActions")} icone={Zap} className="mt-8">
        <DashboardActions actions={actionsRapides} variante="rapide" />
      </DashboardSection>

      {/* ============ À FAIRE MAINTENANT ============ */}
      <DashboardSection
        titre={t("todoNow")}
        icone={Clock}
        className="mt-8"
      >
        {candidatures !== null && livraisons !== null && paiements !== null ? (
          <DashboardActions actions={actionsUrgentes} />
        ) : [donnees.candidatures, donnees.livraisons, donnees.paiements].some(
            (section) => section.statut === "erreur",
          ) ? (
          <ErreurSection onReessayer={onReessayer} />
        ) : (
          <div role="status" aria-label={t("loadingActions")}>
            <SkeletonListe nombre={2} />
          </div>
        )}
      </DashboardSection>

      {/* ============ CANDIDATURES À EXAMINER ============ */}
      <DashboardSection
        titre={t("applicationsToReview")}
        icone={ClipboardList}
        className="mt-8"
        action={
          <Link
            href="/tableau-de-bord/mes-missions"
            className="text-sm font-medium text-ocre-dark hover:underline"
            aria-label={t("allApplications")}
          >
            {t("seeAll")}
          </Link>
        }
      >
        <CandidaturesAExaminer
          etat={donnees.candidatures}
          onReessayer={onReessayer}
        />
      </DashboardSection>

      {/* ============ MISSIONS EN COURS ============ */}
      <DashboardSection
        titre={t("ongoingMissionsTitle")}
        icone={BriefcaseBusiness}
        className="mt-8"
      >
        {missions !== null && candidatures !== null && livraisons !== null ? (
          <ProjetsEnCours
            projets={projets}
            libelleInterlocuteur={t("studentLabel")}
            videTitre={t("noOngoingMission")}
            videDescription={t("noOngoingMissionHint")}
            videHref="/tableau-de-bord/mes-missions"
            videLibelle={t("publishMission")}
          />
        ) : [donnees.missions, donnees.candidatures, donnees.livraisons].some(
            (section) => section.statut === "erreur",
          ) ? (
          <ErreurSection onReessayer={onReessayer} />
        ) : (
          <div role="status" aria-label={t("loadingMissions")}>
            <SkeletonListe nombre={2} />
          </div>
        )}
      </DashboardSection>

      {/* ============ DERNIERS PAIEMENTS ============ */}
      <DashboardSection
        titre={t("latestPayments")}
        icone={Wallet}
        className="mt-8"
        action={
          <Link
            href="/tableau-de-bord/paiements"
            className="text-sm font-medium text-ocre-dark hover:underline"
            aria-label={t("allPayments")}
          >
            {t("seeAll")}
          </Link>
        }
      >
        {derniersPaiements === null ? (
          donnees.paiements.statut === "erreur" ? (
            <ErreurSection
              message={t("paymentsLoadError")}
              onReessayer={onReessayer}
            />
          ) : (
            <div role="status" aria-label={t("loadingPayments")}>
              <SkeletonListe nombre={2} />
            </div>
          )
        ) : derniersPaiements.length === 0 ? (
          <NoticeCard className="flex flex-col items-start gap-3">
            <p className="font-display font-medium">
              {t("noPayment")}
            </p>
            <p className="text-sm text-ink-soft">
              {t("noPaymentHint")}
            </p>

            <Button
              href="/tableau-de-bord/paiements"
              aria-label={t("declarePayment")} size="sm">{t("declarePayment")}</Button>
          </NoticeCard>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            {derniersPaiements.map((paiement) => (
              <NoticeCard key={paiement.id} className="flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 font-display font-medium">
                    {paiement.candidature?.mission?.titre ?? t("missionFallback")}
                  </p>

                  <Tag
                    tone={
                      paiement.statut === "annulee" ? "brique" : "rice"
                    }
                  >
                    {libelleStatutTransaction(paiement.statut)}
                  </Tag>
                </div>

                <p className="tabular-nums text-sm text-ocre-dark">
                  {formatArgent(paiement.montant)}
                </p>

                <p className="text-xs text-ink-soft/85">
                  {paiement.etudiant?.nom ?? t("studentLabel")} ·{" "}
                  {formatDateCourte(paiement.dateCreation)}
                </p>
              </NoticeCard>
            ))}
          </div>
        )}
      </DashboardSection>

      {/* ============ ACTIVITÉ RÉCENTE ============ */}
      <DashboardSection
        titre={t("recentActivity")}
        icone={Clock}
        className="mt-8"
      >
        {notifications !== null ? (
          <>
            {erreurSuppressionActivite && (
              <ErreurSection
                message={erreurSuppressionActivite.message}
                onReessayer={() => {
                  if (erreurSuppressionActivite.type === "tout") {
                    void toutEffacerActivite();
                  } else {
                    void supprimerActivite(erreurSuppressionActivite.id);
                  }
                }}
              />
            )}
            <ActiviteRecente
              evenements={activiteFiltree}
              videTitre={t("noActivity")}
              videDescription={t("noActivityClientHint")}
              onSupprimer={supprimerActivite}
              suppressionEnCoursId={suppressionEnCoursId}
              onToutEffacer={toutEffacerActivite}
              effacementEnCours={effacementEnCours}
            />
          </>
        ) : donnees.notifications.statut === "erreur" ? (
          <ErreurSection
            message={t("activityLoadError")}
            onReessayer={onReessayer}
          />
        ) : (
          <div role="status" aria-label={t("loadingActivity")}>
            <SkeletonListe nombre={3} />
          </div>
        )}
      </DashboardSection>
      {dialogueConfirmation}
    </div>
  );
}

// ============================================================
// VUE ADMIN
// ============================================================

function VueAdmin({
  utilisateur,
  donnees,
  onReessayer,
}: {
  utilisateur: Utilisateur;
  donnees: DonneesAdmin;
  onReessayer: () => void;
}) {
  const t = useTranslations("dashboardPages.overview");
  const tl = useTranslations(
    "dashboardPages.dashboardLib",
  ) as unknown as Traducteur;
  const { argent: formatArgent, nombre: formatNombre } = useFormats();
  const {
    statutMission: libelleStatutMission,
    statutCandidature: libelleStatutCandidature,
    statutLivraison: libelleStatutLivraison,
    statutTransaction: libelleStatutTransaction,
  } = useLabels();
  const { categorie: libelleCategorie } = useOptionLabels();
  const stats =
    donnees.stats.statut === "succes"
      ? donnees.stats.donnees ?? null
      : null;
  const signalements =
    donnees.signalements.statut === "succes"
      ? donnees.signalements.donnees ?? []
      : null;
  const paiements =
    donnees.paiements.statut === "succes"
      ? donnees.paiements.donnees ?? []
      : null;
  const utilisateurs =
    donnees.utilisateurs.statut === "succes"
      ? donnees.utilisateurs.donnees ?? []
      : null;

  const paiementsEnAttente =
    paiements?.filter((paiement) => paiement.statut === "en_attente") ?? [];
  const paiementsTraites =
    paiements?.filter(
      (paiement) =>
        paiement.statut !== "en_attente" && paiement.statut !== "annulee",
    ) ?? [];
  const signalementsOuverts =
    signalements?.filter((signalement) => signalement.statut !== "traite") ??
    [];
  const comptesSuspendus =
    utilisateurs?.filter((utilisateur) => utilisateur.estSuspendu) ?? [];
  const paiementsEnAttenteTotal = stats?.transactions?.parStatut
    ? stats.transactions.parStatut.en_attente ?? 0
    : paiements?.filter((paiement) => paiement.statut === "en_attente").length ?? null;
  const paiementsTraitesTotal = stats?.transactions?.parStatut
    ? Object.entries(stats.transactions.parStatut)
        .filter(([statut]) => statut !== "en_attente" && statut !== "annulee")
        .reduce((total, [, nombre]) => total + nombre, 0)
    : paiements === null
      ? null
      : paiementsTraites.length;
  const montantConfirme =
    stats?.transactions?.montantConfirme ??
    stats?.transactions?.montantsParStatut?.confirmee;
  const montantLibere =
    stats?.transactions?.montantLibere ??
    stats?.transactions?.montantsParStatut?.liberee;

  // « À surveiller » : uniquement les problèmes réellement détectés.
  const surveillance: ActionUrgente[] = [];

  if (signalements !== null && signalementsOuverts.length > 0) {
    surveillance.push({
      id: "signalements",
      priorite: 10,
      icone: ShieldAlert,
      ton: "brique",
      titre: t("reportsToHandle", { count: signalementsOuverts.length }),
      description: t("reportsToHandleHint"),
      libelleAction: t("openReports"),
      href: "/tableau-de-bord/admin/signalements",
    });
  }

  if (paiements !== null && paiementsEnAttente.length > 0) {
    surveillance.push({
      id: "paiements-attente",
      priorite: 20,
      icone: Wallet,
      ton: "ocre",
      titre: t("paymentsToVerify", { count: paiementsEnAttente.length }),
      description: t("paymentsToVerifyHint"),
      libelleAction: t("verifyPayments"),
      href: "/tableau-de-bord/admin/paiements",
    });
  }

  if (utilisateurs !== null && comptesSuspendus.length > 0) {
    surveillance.push({
      id: "comptes-suspendus",
      priorite: 30,
      icone: Users,
      ton: "ink",
      titre: t("suspendedAccounts", { count: comptesSuspendus.length }),
      description: t("suspendedAccountsHint"),
      libelleAction: t("manageAccounts"),
      href: "/tableau-de-bord/admin",
    });
  }

  const activite =
    signalements !== null && paiements !== null
      ? activitePlateformeAdmin({
          signalements,
          paiements,
          t: tl,
          libelleStatutTransaction,
          formatNombre: (valeur) => formatNombre(valeur),
        })
      : [];

  return (
    <div>
      <DashboardHeader
        utilisateur={utilisateur}
        sousTitre={t("subtitleAdmin")}
      />

      {/* ==================== STATISTIQUES GLOBALES ==================== */}
      <section aria-label={t("globalStats")}>
        {donnees.stats.statut === "erreur" ? (
          <ErreurSection
            message={t("globalStatsLoadError")}
            onReessayer={onReessayer}
          />
        ) : stats === null ? (
          <div
            role="status"
            aria-label={t("loadingStats")}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <SkeletonCarte />
            <SkeletonCarte className="hidden sm:flex" />
            <SkeletonCarte className="hidden sm:flex" />
            <SkeletonCarte className="hidden lg:flex" />
          </div>
        ) : (
          <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={Users}
              tone="ocre"
              label={t("registeredUsers")}
              value={stats.nombreInscrits.total}
              sublabel={t("usersBreakdown", {
                etudiants: stats.nombreInscrits.etudiants,
                clients: stats.nombreInscrits.clients,
              })}
            />

            <StatCard
              icon={BriefcaseBusiness}
              tone="ocre"
              label={t("publishedMissions")}
              value={stats.missions.total}
              sublabel={t("missionsCompleted", {
                count: stats.missions.terminees,
              })}
            />

            <StatCard
              icon={Banknote}
              tone="ocre"
              label={t("businessVolume")}
              value={formatArgent(stats.volumeAffairesGlobal)}
              sublabel={
                montantConfirme !== undefined && montantLibere !== undefined
                  ? t("paymentsAmountBreakdown", {
                      confirmees: formatArgent(montantConfirme),
                      liberees: formatArgent(montantLibere),
                    })
                  : undefined
              }
            />

            <StatCard
              icon={Wallet}
              tone="ink"
              label={t("processedPayments")}
              value={paiementsTraitesTotal ?? "—"}
              sublabel={
                paiementsEnAttenteTotal === null
                  ? undefined
                  : t("paymentsAwaiting", { count: paiementsEnAttenteTotal })
              }
            />
          </StaggerContainer>
        )}
      </section>

      {/* ============ À SURVEILLER ============ */}
      <DashboardSection
        titre={t("toWatch")}
        icone={ShieldAlert}
        className="mt-8"
      >
        {signalements !== null &&
        paiements !== null &&
        utilisateurs !== null ? (
          <DashboardActions
            actions={surveillance}
            libelleVide={t("nothingToReport")}
            descriptionVide={t("platformNormal")}
          />
        ) : [donnees.signalements, donnees.paiements, donnees.utilisateurs].some(
            (section) => section.statut === "erreur",
          ) ? (
          <ErreurSection onReessayer={onReessayer} />
        ) : (
          <div role="status" aria-label={t("loadingWatch")}>
            <SkeletonListe nombre={2} />
          </div>
        )}
      </DashboardSection>

      {/* ============ INDICATEURS ============ */}
      <DashboardSection
        titre={t("indicators")}
        icone={TrendingUp}
        className="mt-8"
      >
        {stats === null ? (
          donnees.stats.statut === "erreur" ? (
            <ErreurSection onReessayer={onReessayer} />
          ) : (
            <div role="status" aria-label={t("loadingIndicators")}>
              <SkeletonListe nombre={1} />
            </div>
          )
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <AnneauRepartition
              titre={t("missionsByCategory")}
              sous_titre={t("missionsByCategorySub")}
              donnees={stats.repartitionMissionsParCategorie.map((ligne) => ({
                ...ligne,
                categorie: libelleCategorie(ligne.categorie),
              }))}
              cleValeur="total"
              cleLabel="categorie"
            />

            {stats.missions.parStatut && (
              <AnneauRepartition
                titre={t("missionsByStatus")}
                donnees={Object.entries(stats.missions.parStatut).map(
                  ([statut, total]) => ({
                    categorie: libelleStatutMission(statut),
                    total,
                  }),
                )}
                cleValeur="total"
                cleLabel="categorie"
              />
            )}

            {stats.candidatures?.parStatut && (
              <AnneauRepartition
                titre={t("applicationsByStatus")}
                donnees={Object.entries(stats.candidatures.parStatut).map(
                  ([statut, total]) => ({
                    categorie: libelleStatutCandidature(statut),
                    total,
                  }),
                )}
                cleValeur="total"
                cleLabel="categorie"
              />
            )}

            {stats.livraisons?.parStatut && (
              <AnneauRepartition
                titre={t("deliveriesByStatus")}
                donnees={Object.entries(stats.livraisons.parStatut).map(
                  ([statut, total]) => ({
                    categorie: libelleStatutLivraison(statut),
                    total,
                  }),
                )}
                cleValeur="total"
                cleLabel="categorie"
              />
            )}

            {stats.transactions?.parStatut && (
              <AnneauRepartition
                titre={t("paymentsByStatus")}
                donnees={Object.entries(stats.transactions.parStatut).map(
                  ([statut, total]) => ({
                    categorie: libelleStatutTransaction(statut),
                    total,
                  }),
                )}
                cleValeur="total"
                cleLabel="categorie"
              />
            )}

            {stats.transactions?.montantsParStatut && (
              <AnneauRepartition
                titre={t("paymentAmountsByStatus")}
                donnees={Object.entries(stats.transactions.montantsParStatut).map(
                  ([statut, montant]) => ({
                    categorie: libelleStatutTransaction(statut),
                    montant,
                  }),
                )}
                cleValeur="montant"
                cleLabel="categorie"
                formatValeur={formatArgent}
              />
            )}

            <NoticeCard className="flex flex-col items-center justify-center gap-6 p-6">
              <JaugeCirculaire
                valeur={
                  stats.missions.total > 0
                    ? (stats.missions.terminees / stats.missions.total) * 100
                    : 0
                }
                label={
                  <>
                    {t("gaugeLine1")}
                    <br />
                    {t("gaugeLine2")}
                  </>
                }
                couleur="var(--color-ocre-dark)"
              />

              <p className="text-center text-sm text-ink-soft">
                {t("gaugeSummary", {
                  terminees: stats.missions.terminees,
                  total: stats.missions.total,
                })}
              </p>
            </NoticeCard>
          </div>
        )}
      </DashboardSection>

      {/* ============ ACTIVITÉ PLATEFORME ============ */}
      <DashboardSection
        titre={t("platformActivity")}
        icone={Clock}
        className="mt-8"
      >
        {signalements !== null && paiements !== null ? (
          <ActiviteRecente
            evenements={activite}
            videTitre={t("noRecentActivity")}
            videDescription={t("noRecentActivityHint")}
          />
        ) : donnees.signalements.statut === "erreur" ||
          donnees.paiements.statut === "erreur" ? (
          <ErreurSection onReessayer={onReessayer} />
        ) : (
          <div role="status" aria-label={t("loadingPlatformActivity")}>
            <SkeletonListe nombre={3} />
          </div>
        )}
      </DashboardSection>
    </div>
  );
}