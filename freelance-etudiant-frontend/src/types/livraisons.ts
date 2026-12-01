import type { Candidature } from "./candidatures";
import type { Evaluation } from "./evaluations";

export type StatutLivraison =
  | "brouillon"
  | "en_attente"
  | "resoumise"
  | "validee"
  | "correction_demandee";

export interface Livraison {
  id: string;

  candidatureId: string;

  fichierUrl?: string | null;

  lienLivrable?: string | null;

  plateforme?: "github" | "gitlab" | null;

  branche?: string | null;

  piecesJointes?: PieceJointeLivraison[] | null;

  commentaireLivraison?: string | null;

  statut: StatutLivraison;

  commentaireCorrection?: string | null;

  correctionUtilisee?: boolean;

  numeroVersionCourante?: number;

  nombreRevisions?: number;

  maxRevisions?: number | null;

  brouillonDonnees?: BrouillonLivraison | null;

  piecesJointesCorrection?: PieceJointeLivraison[] | null;

  versions?: VersionLivraisonDetail[];

  historique?: VersionLivraison[];

  candidature?: Candidature;

  /**
   * Evaluations liées à cette livraison. Le backend charge cette
   * relation sur GET /livraisons/client/toutes et /livraisons/me :
   * elle permet au client de savoir si l'évaluation obligatoire
   * (fin de projet) a déjà été effectuée.
   */
  evaluations?: Evaluation[];

  dateLivraison: string;

  dateDerniereSoumission?: string;

  dateValidation?: string | null;
}

export interface VersionLivraison {
  numeroVersion?: number;
  auteurId?: string | null;
  fichierUrl?: string | null;
  piecesJointes?: PieceJointeLivraison[] | null;
  lienLivrable?: string | null;
  plateforme?: "github" | "gitlab" | null;
  branche?: string | null;
  commentaireLivraison?: string | null;
  statut: StatutLivraison;
  commentaireCorrection?: string | null;
  piecesJointesCorrection?: PieceJointeLivraison[] | null;
  dateLivraison: string;
  dateDerniereSoumission: string;
  dateValidation?: string | null;
  dateArchive: string;
}

export interface BrouillonLivraison {
  fichierUrl?: string | null;
  piecesJointes?: PieceJointeLivraison[] | null;
  lienLivrable?: string | null;
  plateforme?: "github" | "gitlab" | null;
  branche?: string | null;
  commentaireLivraison?: string | null;
  dateMaj: string;
}

export interface VersionLivraisonDetail {
  id: string;
  numeroVersion: number;
  auteurId?: string | null;
  methode?: "depot" | "fichiers" | "mixte" | null;
  fichierUrl?: string | null;
  piecesJointes?: PieceJointeLivraison[] | null;
  lienLivrable?: string | null;
  plateforme?: "github" | "gitlab" | null;
  branche?: string | null;
  commentaireSoumission?: string | null;
  statut: "soumise" | "correction_demandee" | "acceptee";
  commentaireCorrection?: string | null;
  piecesJointesCorrection?: PieceJointeLivraison[] | null;
  dateSoumission: string;
  dateDecision?: string | null;
}

export interface PieceJointeLivraison {
  url: string;

  nom: string;

  tailleOctets?: number;
}
