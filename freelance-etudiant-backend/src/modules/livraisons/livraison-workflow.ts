import { ConflictException } from '@nestjs/common';
import { StatutLivraison } from './enums/statut-livraison.enum';

/**
 * Machine a etats centralisee du workflow de livraison.
 * Controle toutes les transitions autorisees entre preparation, soumission,
 * demande de correction, resoumission et acceptation finale.
 */
export class LivraisonWorkflow {
  static estEnAttenteExamen(statut: StatutLivraison): boolean {
    return (
      statut === StatutLivraison.EN_ATTENTE ||
      statut === StatutLivraison.RESOUMISE
    );
  }

  static estVerrouillee(statut: StatutLivraison): boolean {
    return statut === StatutLivraison.VALIDEE;
  }

  static assertPeutSauvegarderBrouillon(statut?: StatutLivraison | null): void {
    if (!statut) return;
    if (this.estVerrouillee(statut)) {
      throw new ConflictException(
        'Cette livraison a déjà été validée et ne peut plus être modifiée.',
      );
    }
    if (this.estEnAttenteExamen(statut)) {
      throw new ConflictException(
        'Une livraison est déjà en attente de validation pour cette mission.',
      );
    }
    if (
      statut !== StatutLivraison.BROUILLON &&
      statut !== StatutLivraison.CORRECTION_DEMANDEE
    ) {
      throw new ConflictException(
        'Impossible d’enregistrer un brouillon dans l’état actuel de la livraison.',
      );
    }
  }

  static assertPeutSoumettre(statut?: StatutLivraison | null): void {
    if (!statut) return;
    if (this.estVerrouillee(statut)) {
      throw new ConflictException(
        'Cette livraison a déjà été validée et ne peut plus être modifiée.',
      );
    }
    if (this.estEnAttenteExamen(statut)) {
      throw new ConflictException(
        'Une livraison est déjà en attente de validation pour cette mission.',
      );
    }
    if (
      statut !== StatutLivraison.BROUILLON &&
      statut !== StatutLivraison.CORRECTION_DEMANDEE
    ) {
      throw new ConflictException(
        'Transition de soumission non autorisée pour cette livraison.',
      );
    }
  }

  static statutApresSoumission(
    numeroVersionCourante: number,
  ): StatutLivraison {
    return numeroVersionCourante >= 1
      ? StatutLivraison.RESOUMISE
      : StatutLivraison.EN_ATTENTE;
  }

  static assertPeutValider(statut: StatutLivraison): void {
    if (this.estVerrouillee(statut)) {
      throw new ConflictException('Cette livraison est déjà validée.');
    }
    if (!this.estEnAttenteExamen(statut)) {
      throw new ConflictException(
        "Cette livraison n'est plus en attente de validation.",
      );
    }
  }

  static assertPeutDemanderCorrection(
    statut: StatutLivraison,
    nombreRevisions: number,
    maxRevisions?: number | null,
  ): void {
    if (this.estVerrouillee(statut)) {
      throw new ConflictException(
        'Une livraison déjà validée ne peut plus être envoyée en correction.',
      );
    }
    if (!this.estEnAttenteExamen(statut)) {
      throw new ConflictException(
        "Cette livraison ne peut plus faire l'objet d'une demande de correction.",
      );
    }
    if (
      maxRevisions !== null &&
      maxRevisions !== undefined &&
      nombreRevisions >= maxRevisions
    ) {
      throw new ConflictException(
        'Le nombre maximal de révisions autorisées pour cette livraison a été atteint.',
      );
    }
  }
}
