"use client";

import {
  useState,
} from "react";
import {
  MessageCircle,
  ExternalLink,
  CircleCheck,
  CircleX,
  Clock,
  Star,
  FileUp,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useLabels } from "@/i18n/use-labels";
import { useFormats } from "@/i18n/use-formats";

import { api, ApiError, lienExterneSur } from "@/lib/api";
import { PieceJointeAffichage } from "@/components/shared/PieceJointe";
import { useAuth } from "@/lib/auth-context";

import type { Candidature } from "@/types/candidatures";
import type { Evaluation } from "@/types/evaluations";
import type { Livraison, PieceJointeLivraison } from "@/types/livraisons";
import type { Transaction } from "@/types/paiements";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/Toast";
import {
  Field,
  Input,
  Textarea,
} from "@/components/ui/Field";

import {
  NoticeCard,
  Tag,
} from "@/components/ui/Notice";


// ============================================================
// LIVRAISON CLIENT
// ============================================================

export function LivraisonClient({
  candidature,
  livraison,
  paiements,
  onRafraichir,
}: {
  candidature: Candidature;
  livraison: Livraison;
  paiements: Transaction[];
  onRafraichir: () => Promise<void>;
}) {
  const t = useTranslations("deliveriesPage");
  const { statutLivraison: libelleStatutLivraison } = useLabels();
  const { dateHeure } = useFormats();
  const etudiantId =
    candidature.etudiant
      ?.utilisateur?.id ??
    undefined;

  const etudiantNom =
    candidature.etudiant
      ?.utilisateur?.nom ??
    t("student");

  // ==========================================================
  // ÉVALUATIONS (RG-037 / RG-065 / RG-066)
  // Une livraison peut désormais porter deux évaluations
  // (client -> étudiant ET étudiant -> client). Chaque partie
  // ne doit voir et gérer QUE la sienne : on filtre par
  // evaluateurId. Le backend garantit l'unicité par
  // (livraison_id, evaluateur_id).
  // ==========================================================
  const { utilisateur } = useAuth();

  const maEvaluation =
    livraison.evaluations?.find(
      (evaluation) =>
        evaluation.evaluateurId ===
        utilisateur?.id,
    ) ?? null;

  const [
    commentaireCorrection,
    setCommentaireCorrection,
  ] = useState(
    livraison.commentaireCorrection ??
      "",
  );
  const [piecesJointesCorrection, setPiecesJointesCorrection] =
    useState<PieceJointeLivraison[]>([]);
  const [uploadCorrectionEnCours, setUploadCorrectionEnCours] =
    useState(false);

  const [envoi, setEnvoi] =
    useState(false);

  const [erreur, setErreur] =
    useState<string | null>(null);

  const [statut, setStatut] =
    useState(livraison.statut);

  const [action, setAction] =
    useState<
      "valider" | "corriger" | null
    >(null);

  const toast = useToast();

  // La validation est irréversible côté backend (statut « validée ») et
  // peut libérer un paiement : elle exige une confirmation explicite.
  const [confirmerValidation, setConfirmerValidation] =
    useState(false);

  // ==========================================================
  // ÉVALUATION OBLIGATOIRE (fin de projet)
  //
  // Règle métier backend (EvaluationsService.create) :
  //   livraison validée + paiement CONFIRMEE/LIBEREE
  //   + une seule évaluation par livraison.
  // Le formulaire n'est affiché que lorsque ces conditions
  // sont réunies côté frontend ; le backend reste la
  // protection principale en cas d'appel direct à l'API.
  // ==========================================================

  // Note choisie : 0 = aucune, 1 à 5 sinon.
  const [note, setNote] =
    useState(0);

  const [
    commentaireEvaluation,
    setCommentaireEvaluation,
  ] = useState("");

  const [
    evaluationEnvoi,
    setEvaluationEnvoi,
  ] = useState(false);

  const [
    evaluationErreur,
    setEvaluationErreur,
  ] = useState<string | null>(null);

  // Réussite locale de l'évaluation : empêche une deuxième
  // soumission dès la première réussite, même avant le
  // rafraîchissement des données (le backend rejette de
  // toute façon un second appel avec 409).
  const [
    evaluationEnvoyee,
    setEvaluationEnvoyee,
  ] = useState(false);
  const [editionEvaluation, setEditionEvaluation] = useState(false);

  // ==========================================================
  // ÉTAT DU WORKFLOW DE FIN DE PROJET
  // Dérivé des statuts renvoyés par le backend :
  //   livraison validee + paiement confirmee/liberee
  //   + evaluation effectuee -> projet termine.
  // ==========================================================

  const paiementsCandidature =
    paiements.filter(
      (transaction) =>
        transaction.candidatureId ===
        candidature.id,
    );

  const paiementConfirme =
    paiementsCandidature.some(
      (transaction) =>
        transaction.statut ===
          "confirmee" ||
        transaction.statut === "liberee",
    );

  const paiementEnAttente =
    !paiementConfirme &&
    paiementsCandidature.some(
      (transaction) =>
        transaction.statut === "en_attente",
    );

  const paiementAnnule =
    !paiementConfirme &&
    !paiementEnAttente &&
    paiementsCandidature.length > 0;

  // Les évaluations sont chargées par le backend avec la
  // livraison (relation "evaluations"). Seule MA propre
  // évaluation (client -> étudiant) compte ici.
  const evaluationExistante =
    Boolean(maEvaluation);

  const evaluationEffectuee =
    evaluationExistante || evaluationEnvoyee;

  const livraisonValidee =
    statut === "validee";

  const projetTermine =
    livraisonValidee &&
    paiementConfirme &&
    evaluationEffectuee;
  const enAttenteExamen =
    statut === "en_attente" || statut === "resoumise";
  const peutDemanderCorrection =
    livraison.maxRevisions == null ||
    (livraison.nombreRevisions ?? 0) < livraison.maxRevisions;

  // ==========================================================
  // ENVOI DE L'ÉVALUATION
  // POST /livraisons/:livraisonId/evaluation
  // Corps attendu par CreateEvaluationDto : { note, commentaire? }
  // ==========================================================

  async function envoyerEvaluation(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (
      evaluationEnvoi ||
      evaluationEnvoyee ||
      evaluationExistante
    ) {
      return;
    }

    if (note < 1) {
      setEvaluationErreur(t("errRating"));
      return;
    }

    setEvaluationErreur(null);
    setEvaluationEnvoi(true);

    try {
      await api.post<Evaluation>(
        `/livraisons/${livraison.id}/evaluation`,
        {
          note,

          // commentaire facultatif : JSON.stringify retire
          // automatiquement la clé si elle vaut undefined.
          commentaire:
            commentaireEvaluation.trim() ||
            undefined,
        },
      );

      // Succès : on ferme le formulaire (via evaluationEnvoyee),
      // on affiche la confirmation, puis on rafraîchit les
      // données (livraison + évaluations + statut mission)
      // sans recharger toute la page.
      setEvaluationEnvoyee(true);

      await onRafraichir();
    } catch (error) {
      console.error(
        "Erreur lors de l'envoi de l'évaluation :",
        error,
      );

      if (
        error instanceof ApiError
      ) {
        // 400 : paiement non confirmé / livraison non validée ;
        // 403 : mission n'appartenant pas au client ;
        // 409 : évaluation déjà effectuée ; autre : erreur serveur.
        // On affiche le message métier du backend.
        setEvaluationErreur(
          error.message ||
            t("errSendReview"),
        );
      } else {
        setEvaluationErreur(
          t("errSendReviewNetworkCheck"),
        );
      }
    } finally {
      setEvaluationEnvoi(false);
    }
  }

  async function enregistrerEvaluation() {
    if (!maEvaluation || note < 1) return;

    setEvaluationEnvoi(true);
    setEvaluationErreur(null);
    try {
      await api.patch<Evaluation>(`/evaluations/${maEvaluation.id}`, {
        note,
        commentaire: commentaireEvaluation.trim() || undefined,
      });
      setEditionEvaluation(false);
      await onRafraichir();
    } catch (error) {
      setEvaluationErreur(
        error instanceof ApiError
          ? error.message
          : t("errEditReview"),
      );
    } finally {
      setEvaluationEnvoi(false);
    }
  }

  // ==========================================================
  // ACTION CLIENT
  // ==========================================================

  async function handleAction(
    actionType:
      | "valider"
      | "corriger",
  ) {
    if (envoi) {
      return;
    }

    if (
      actionType === "corriger" &&
      !commentaireCorrection.trim()
    ) {
      setErreur(t("errCorrectionsRequired"));
      return;
    }

    setErreur(null);
    setEnvoi(true);
    setAction(actionType);

    try {
      if (
        actionType === "valider"
      ) {
        const resultat =
          await api.patch<Livraison>(
            `/livraisons/${livraison.id}/valider`,
          );

        setStatut(
          resultat.statut ??
            "validee",
        );
        toast.succes(t("validatedToast"));
      } else {
        const resultat =
          await api.patch<Livraison>(
            `/livraisons/${livraison.id}/demander-correction`,
            {
              commentaireCorrection:
                commentaireCorrection.trim(),
              piecesJointes: piecesJointesCorrection,
            },
          );

        setStatut(
          resultat.statut ??
            "correction_demandee",
        );
        toast.succes(t("correctionSentToast"));
      }

    } catch (error) {
      console.error(
        "Erreur lors de l'action sur la livraison :",
        error,
      );

      setErreur(
        error instanceof ApiError
          ? error.message
          : t("errProcessDelivery"),
      );
    } finally {
      setEnvoi(false);
      setAction(null);
      setConfirmerValidation(false);
    }
  }

  async function ajouterPiecesCorrection(files: FileList | File[]) {
    const selections = Array.from(files);
    if (!selections.length) return;
    if (piecesJointesCorrection.length + selections.length > 10) {
      setErreur(t("errMaxFiles"));
      return;
    }

    setErreur(null);
    setUploadCorrectionEnCours(true);
    try {
      const nouvelles: PieceJointeLivraison[] = [];
      for (const file of selections) {
        const formData = new FormData();
        formData.append("file", file);
        const resultat = await api.upload<{
          url: string;
          nomFichier: string;
          tailleOctets: number;
        }>("/uploads/document", formData);
        nouvelles.push({
          url: resultat.url,
          nom: resultat.nomFichier,
          tailleOctets: resultat.tailleOctets,
        });
      }
      setPiecesJointesCorrection((precedentes) => [
        ...precedentes,
        ...nouvelles,
      ]);
    } catch (error) {
      setErreur(
        error instanceof ApiError
          ? error.message
          : t("errAddFile"),
      );
    } finally {
      setUploadCorrectionEnCours(false);
    }
  }

  return (
    <NoticeCard>
      {/* EN-TÊTE */}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className=" text-xs text-ink-soft font-medium">
            {t("deliveryReceived")}
          </p>

          <h2 className="mt-2 font-display text-xl font-medium">
            {candidature.mission?.titre ??
              t("mission")}
          </h2>

          <p className="mt-1 text-sm text-ink-soft">
            {t("studentName", { nom: etudiantNom })}
          </p>
        </div>

        {etudiantId && (
          <Button
            href={`/tableau-de-bord/messages?contact=${encodeURIComponent(
              etudiantId,
            )}&nom=${encodeURIComponent(
              etudiantNom,
            )}&livraison=${encodeURIComponent(livraison.id)}`} size="sm"
              variant="ghost"
              className="inline-flex items-center gap-2">
              <MessageCircle
                size={16}
              />
              {t("chatWithStudent")}
            </Button>
        )}
      </div>

      {/* STATUT */}

      <div className="mt-5 border-t border-ink/15 pt-5">
        <Tag
          tone={
            statut === "validee"
              ? "rice"
              : statut ===
                  "correction_demandee"
                ? "brique"
                : "ink"
          }
        >
          {libelleStatutLivraison(statut)}
        </Tag>
        <p className="mt-2 text-sm text-ink-soft">
          {t("deliverySentOn", {
            date: dateHeure(
              livraison.dateDerniereSoumission ?? livraison.dateLivraison,
            ),
          })}
        </p>
      </div>

      {/* LIVRABLE */}

      {livraison.lienLivrable && (
        <div className="mt-5">
          <a
            href={
              lienExterneSur(livraison.lienLivrable) ?? "#"
            }
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 break-all text-sm text-ocre-dark hover:underline"
          >
            <ExternalLink size={16} />
            {t("openDeliverable")}
          </a>
        </div>
      )}

      {livraison.piecesJointes && livraison.piecesJointes.length > 0 && (
        <div className="mt-5">
          <p className=" text-xs text-ink-soft font-medium">
            {t("deliveredFiles")}
          </p>
          <ul className="mt-2 space-y-2 text-sm">
            {livraison.piecesJointes.map((piece) => (
              <li key={piece.url}>
                <PieceJointeAffichage url={piece.url} nom={piece.nom} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* COMMENTAIRE ÉTUDIANT */}

      {livraison.commentaireLivraison && (
        <div className="mt-5 rounded-lg border border-ink/10 bg-ink/5 p-4">
          <p className=" text-xs text-ink-soft font-medium">
            {t("studentComment")}
          </p>

          <p className="mt-2 text-sm text-ink">
            {
              livraison.commentaireLivraison
            }
          </p>
        </div>
      )}

      {livraison.historique && livraison.historique.length > 0 && (
        <section className="mt-5 border-t border-ink/15 pt-5">
          <h3 className=" text-xs text-ink-soft font-medium">
            {t("deliveryHistory")}
          </h3>
          <ol className="cascade mt-3 space-y-3">
            {livraison.historique.map((version, index) => (
              <li
                key={`${version.dateArchive}-${index}`}
                className="rounded-lg border border-ink/10 bg-ink/[0.03] p-3 text-sm"
              >
                <p className="text-ink-soft">
                  {t("previousSubmission", {
                    date: dateHeure(version.dateDerniereSoumission),
                  })}
                </p>
                {version.commentaireCorrection && (
                  <p className="mt-2">
                    <span className="font-medium">{t("correctionRequested")}: </span>
                    {version.commentaireCorrection}
                  </p>
                )}
                {version.lienLivrable && (
                  <a
                    href={lienExterneSur(version.lienLivrable) ?? "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-2 break-all text-ocre-dark hover:underline"
                  >
                    <ExternalLink size={14} />
                    {t("openDeliverable")}
                  </a>
                )}
                {version.piecesJointes && version.piecesJointes.length > 0 && (
                  <ul className="mt-2 space-y-2">
                    {version.piecesJointes.map((piece) => (
                      <li key={piece.url}>
                        <PieceJointeAffichage url={piece.url} nom={piece.nom} />
                      </li>
                    ))}
                  </ul>
                )}
                {version.commentaireLivraison && (
                  <p className="mt-2">{version.commentaireLivraison}</p>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* COMMENTAIRE CORRECTION */}

      {statut ===
        "correction_demandee" &&
        livraison.commentaireCorrection && (
          <div className="mt-5 rounded-lg border border-brique/20 bg-brique/5 p-4">
            <p className=" text-xs text-brique font-medium">
              {t("correctionRequested")}
            </p>

            <p className="mt-2 text-sm text-ink">
              {
                livraison.commentaireCorrection
              }
            </p>
          </div>
        )}

      {livraison.piecesJointesCorrection &&
        livraison.piecesJointesCorrection.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-medium text-ink-soft">
              {t("correctionFiles")}
            </p>
            <ul className="mt-2 space-y-2">
              {livraison.piecesJointesCorrection.map((piece) => (
                <li key={piece.url}>
                  <PieceJointeAffichage url={piece.url} nom={piece.nom} />
                </li>
              ))}
            </ul>
          </div>
        )}

      {/* ACTIONS CLIENT */}

      {enAttenteExamen && (
        <div className="mt-6 border-t border-ink/15 pt-6">
          <p className=" text-xs text-ink-soft font-medium">
            {t("actions")}
          </p>

          {peutDemanderCorrection && (
          <div className="mt-4">
            <Field
              label={t("correctionComment")}
              htmlFor={`correction-${candidature.id}`}
            >
              <Textarea
                id={`correction-${candidature.id}`}
                rows={3}
                value={
                  commentaireCorrection
                }
                onChange={(event) =>
                  setCommentaireCorrection(
                    event.target.value,
                  )
                }
                placeholder={t("correctionPlaceholder")}
                disabled={envoi}
              />
            </Field>
            <label
              htmlFor={`fichiers-correction-${candidature.id}`}
              className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm text-ink-soft hover:text-ink"
            >
              <FileUp size={16} aria-hidden="true" />
              {uploadCorrectionEnCours
                ? t("uploadingFiles")
                : t("attachCorrectionFiles")}
              <input
                id={`fichiers-correction-${candidature.id}`}
                type="file"
                multiple
                className="sr-only"
                onChange={(event) => {
                  void ajouterPiecesCorrection(event.target.files ?? []);
                  event.target.value = "";
                }}
                disabled={envoi || uploadCorrectionEnCours}
              />
            </label>
            {piecesJointesCorrection.length > 0 && (
              <ul className="mt-2 space-y-2 text-sm">
                {piecesJointesCorrection.map((piece, index) => (
                  <li
                    key={`${piece.url}-${index}`}
                    className="flex items-center justify-between gap-3 border border-ink/10 px-3 py-2"
                  >
                    <span className="min-w-0 truncate">{piece.nom}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setPiecesJointesCorrection((precedentes) =>
                          precedentes.filter((_, i) => i !== index),
                        )
                      }
                      aria-label={t("removeFile", { nom: piece.nom })}
                      className="shrink-0 text-brique"
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          )}

          {!peutDemanderCorrection && (
            <p className="mt-4 text-sm text-ink-soft">
              {t("noMoreCorrection")}
            </p>
          )}

          {erreur && (
            <p className="mt-3 text-xs text-brique">
              {erreur}
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-3">
            {/* VALIDER */}

            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="inline-flex items-center gap-2 border border-rice/30 text-rice hover:bg-rice/10"
              onClick={() =>
                setConfirmerValidation(true)
              }
              disabled={envoi}
            >
              <CircleCheck size={16} />

              {envoi &&
              action === "valider"
                ? t("validating")
                : t("validateDelivery")}
            </Button>

            {/* CORRECTION */}

            {peutDemanderCorrection && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="inline-flex items-center gap-2 border border-brique/30 text-brique hover:bg-brique/10"
              onClick={() =>
                handleAction("corriger")
              }
              disabled={
                envoi ||
                uploadCorrectionEnCours ||
                !commentaireCorrection.trim()
              }
            >
              <CircleX size={16} />

              {envoi &&
              action === "corriger"
                ? t("sending")
                : t("requestCorrection")}
            </Button>
            )}
          </div>

          <ConfirmDialog
            ouvert={confirmerValidation}
            titre={t("confirmValidateTitle")}
            description={t("confirmValidateDescription")}
            libelleConfirmer={t("confirmValidateAction")}
            destructif={false}
            enCours={envoi && action === "valider"}
            onConfirmer={() => void handleAction("valider")}
            onAnnuler={() => setConfirmerValidation(false)}
          />
        </div>
      )}

{/* =========================================================
          WORKFLOW DE FIN DE PROJET
          Livraison validée -> Paiement -> Évaluation -> Terminé
          ==================================================== */}

      {statut === "validee" && (
        <div className="mt-5 border-t border-ink/15 pt-5">
          <p className=" text-xs text-ink-soft font-medium">
            {t("projectStatus")}
          </p>

          <ul className="mt-3 space-y-2 text-sm">
            <li className="flex items-center gap-2 text-rice">
              <CircleCheck
                size={16}
                aria-hidden="true"
              />
              {t("deliveryValidated")}
            </li>

            {!paiementConfirme &&
              (paiementEnAttente ? (
                <li className="flex flex-wrap items-center gap-2 text-ocre">
                  <Clock
                    size={16}
                    aria-hidden="true"
                  />
                  {t("paymentDeclared")}
                  <Button href="/tableau-de-bord/paiements" size="sm"
                      variant="ghost"
                      className="border border-ocre/30 text-ocre hover:bg-ocre/10">
                      {t("trackPayment")}
                    </Button>
                </li>
              ) : paiementAnnule ? (
                <li className="flex flex-wrap items-center gap-2 text-brique">
                  <CircleX
                    size={16}
                    aria-hidden="true"
                  />
                  {t("paymentCancelled")}
                  <Button href="/tableau-de-bord/paiements" size="sm"
                      variant="ghost"
                      className="border border-brique/30 text-brique hover:bg-brique/10">
                      {t("retryPayment")}
                    </Button>
                </li>
              ) : (
                <li className="flex flex-wrap items-center gap-2 text-ocre">
                  <Clock
                    size={16}
                    aria-hidden="true"
                  />
                  {t("paymentRequired")}
                  <Button href="/tableau-de-bord/paiements" size="sm"
                      variant="ghost"
                      className="border border-ocre/30 text-ocre hover:bg-ocre/10">
                      {t("payNow")}
                    </Button>
                </li>
              ))}

            {paiementConfirme && (
              <li className="flex items-center gap-2 text-rice">
                <CircleCheck
                  size={16}
                  aria-hidden="true"
                />
                {t("paymentConfirmed")}
              </li>
            )}

            {paiementConfirme &&
              (evaluationEffectuee ? (
                <li className="flex items-center gap-2 text-rice">
                  <CircleCheck
                    size={16}
                    aria-hidden="true"
                  />
                  {t("reviewDone")}
                </li>
              ) : (
                <li className="flex items-center gap-2 text-ocre">
                  <Star
                    size={16}
                    aria-hidden="true"
                  />
                  {t("reviewRequired")}
                </li>
              ))}
          </ul>

          {projetTermine && (
            <p className="mt-3 inline-flex items-center gap-2 rounded-lg border border-rice/20 bg-rice/5 px-3 py-2 text-sm font-medium text-rice">
              <CircleCheck
                size={16}
                aria-hidden="true"
              />
              {t("projectCompleted")}
            </p>
          )}
        </div>
      )}

      {/* =========================================================
          ÉVALUATION OBLIGATOIRE
          Affichée uniquement si :
            - la livraison est validée ;
            - le paiement correspondant est confirmé ou libéré ;
            - aucune évaluation n'existe encore.
          Le backend (EvaluationsService.create) reste la
          protection principale : il refuse 400/403/409 sinon.
          ==================================================== */}

      {statut === "validee" &&
        paiementConfirme &&
        !evaluationEffectuee && (
          <form
            onSubmit={
              envoyerEvaluation
            }
            className="mt-5 border-t border-ink/15 pt-5"
          >
            <p className=" text-xs text-ink-soft font-medium">
              {t("reviewDelivery")}
            </p>

            <p className="mt-1 text-sm text-ink-soft">
              {t("reviewMandatory")}
            </p>

            <div
              className="mt-4 flex items-center gap-1"
              role="radiogroup"
              aria-label={t("ratingGroup")}
            >
              {[1, 2, 3, 4, 5].map(
                (valeur) => (
                  <button
                    key={valeur}
                    type="button"
                    role="radio"
                    aria-checked={
                      note === valeur
                    }
                    aria-label={t("ratingOutOf", { valeur })}
                    disabled={
                      evaluationEnvoi
                    }
                    onClick={() =>
                      setNote(valeur)
                    }
                    className="rounded p-1 transition-colors hover:bg-ocre/10 disabled:opacity-50"
                  >
                    <Star
                      size={20}
                      aria-hidden="true"
                      className={
                        valeur <= note
                          ? "fill-ocre-dark text-ocre-dark"
                          : "text-ink/30"
                      }
                    />
                  </button>
                ),
              )}

              {note > 0 && (
                <span className="ml-2 tabular-nums text-sm text-ocre-dark">
                  {note}/5
                </span>
              )}
            </div>

            <div className="mt-4 max-w-xl">
              <Field
                label={t("commentOptional")}
                htmlFor={`evaluation-${candidature.id}`}
              >
                <Textarea
                  id={`evaluation-${candidature.id}`}
                  rows={3}
                  value={
                    commentaireEvaluation
                  }
                  onChange={(event) =>
                    setCommentaireEvaluation(
                      event.target.value,
                    )
                  }
                  placeholder={t("workFeedbackPlaceholder")}
                  disabled={
                    evaluationEnvoi
                  }
                />
              </Field>
            </div>

            {evaluationErreur && (
              <p className="mt-3 text-xs text-brique">
                {evaluationErreur}
              </p>
            )}

            <Button
              type="submit"
              size="sm"
              className="mt-4"
              disabled={
                evaluationEnvoi || note < 1
              }
            >
              {evaluationEnvoi
                ? t("sending")
                : t("sendReview")}
            </Button>
          </form>
        )}

      {/* =========================================================
          VOTRE ÉVALUATION (RG-065)
          Affichée une fois envoyée : consultation + modification
          de SA propre évaluation uniquement (maEvaluation est
          filtrée par evaluateurId).
          ==================================================== */}

      {maEvaluation && (
        <div className="mt-5 rounded-lg border border-ink/10 bg-ink/[0.03] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium">
              {t("yourReview", { note: maEvaluation.note })}
            </p>
            {!editionEvaluation && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setNote(maEvaluation.note);
                  setCommentaireEvaluation(
                    maEvaluation.commentaire ?? "",
                  );
                  setEditionEvaluation(true);
                }}
              >
                {t("edit")}
                    </Button>
            )}
          </div>

          {editionEvaluation && (
            <div className="mt-4 max-w-xl">
              <Field
                label={t("rating")}
                htmlFor={`evaluation-modification-${candidature.id}`}
              >
                <Input
                  id={`evaluation-modification-${candidature.id}`}
                  type="number"
                  min={1}
                  max={5}
                  value={note}
                  onChange={(event) => setNote(Number(event.target.value))}
                />
              </Field>
              <Field
                label={t("commentOptional")}
                htmlFor={`evaluation-commentaire-${candidature.id}`}
              >
                <Textarea
                  id={`evaluation-commentaire-${candidature.id}`}
                  rows={3}
                  value={commentaireEvaluation}
                  onChange={(event) => setCommentaireEvaluation(event.target.value)}
                />
              </Field>
              <div className="mt-3 flex gap-2">
                <Button
                  size="sm"
                  disabled={evaluationEnvoi || note < 1}
                  onClick={() => void enregistrerEvaluation()}
                >
                  {t("save")}
                      </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setEditionEvaluation(false)}
                >
                  {t("close")}
                      </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ÉVALUATION ENVOYÉE */}

      {evaluationEnvoyee && (
        <div className="mt-5 rounded-lg border border-rice/20 bg-rice/5 p-4">
          <p className="text-sm text-rice">
            {t("reviewSent")}
          </p>
        </div>
      )}
    </NoticeCard>
  );
}
