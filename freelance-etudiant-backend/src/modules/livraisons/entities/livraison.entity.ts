import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { Candidature } from '../../candidatures/entities/candidature.entity';
import { StatutLivraison } from '../enums/statut-livraison.enum';
import { Evaluation } from '../../evaluations/entities/evaluation.entity';
import { LivraisonVersion } from './livraison-version.entity';

/**
 * Piece jointe d'une livraison (livrable etudiant ou capture/document de
 * correction client). Le backend ne stocke pas les fichiers lui-meme :
 * chaque piece est deja envoyee a POST /uploads/document et seule la
 * metadonnee (URL relative + nom original + taille) est persistee ici.
 */
export interface PieceJointeLivraison {
  url: string;
  nom: string;
  tailleOctets?: number;
}

export interface BrouillonLivraison {
  fichierUrl?: string | null;
  piecesJointes?: PieceJointeLivraison[] | null;
  lienLivrable?: string | null;
  plateforme?: 'github' | 'gitlab' | null;
  branche?: string | null;
  commentaireLivraison?: string | null;
  dateMaj: string;
}

export interface VersionLivraison {
  numeroVersion?: number;
  auteurId?: string | null;
  fichierUrl?: string | null;
  piecesJointes?: PieceJointeLivraison[] | null;
  lienLivrable?: string | null;
  plateforme?: 'github' | 'gitlab' | null;
  branche?: string | null;
  commentaireLivraison?: string | null;
  statut: StatutLivraison;
  commentaireCorrection?: string | null;
  piecesJointesCorrection?: PieceJointeLivraison[] | null;
  dateLivraison: Date;
  dateDerniereSoumission: Date;
  dateValidation?: Date | null;
  dateArchive: Date;
}

/**
 * Table Livraison : materialise le workflow bidirectionnel de livraison,
 * d'examen, de revision et de validation entre etudiant et client.
 * RG8 : un etudiant ne peut livrer que pour une candidature acceptee.
 * RG5 / RG12 : un projet ne peut etre evalue qu'apres validation par le
 * client qui a publie la mission correspondante.
 */
@Entity('livraisons')
export class Livraison {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @OneToOne(() => Candidature, (candidature) => candidature.livraison, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'candidature_id' })
  candidature!: Candidature;

  @Column({ name: 'candidature_id' })
  candidatureId!: string;

  @Column({ name: 'fichier_url', type: 'varchar', length: 500, nullable: true })
  fichierUrl?: string;

  /**
   * Livraisons de type "Fichiers" : tableau de pieces jointes deja
   * uploadees via POST /uploads/document (voir PieceJointeLivraison).
   */
  @Column({ name: 'pieces_jointes', type: 'jsonb', nullable: true })
  piecesJointes?: PieceJointeLivraison[] | null;

  @Column({ name: 'lien_livrable', type: 'varchar', length: 500, nullable: true })
  lienLivrable?: string;

  @Column({ name: 'plateforme', type: 'varchar', length: 20, nullable: true })
  plateforme?: 'github' | 'gitlab' | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  branche?: string;

  @Column({ type: 'text', nullable: true })
  commentaireLivraison?: string;

  @Column({
    type: 'enum',
    enum: StatutLivraison,
    default: StatutLivraison.EN_ATTENTE,
  })
  statut!: StatutLivraison;

  @Column({ name: 'commentaire_correction', type: 'text', nullable: true })
  commentaireCorrection?: string;

  @Column({ name: 'pieces_jointes_correction', type: 'jsonb', nullable: true })
  piecesJointesCorrection?: PieceJointeLivraison[] | null;

  /**
   * Conserve pour retrocompatibilite du schema existant. Indique qu'au moins
   * une demande de correction a eu lieu, sans bloquer de nouvelles revisions
   * (controlees explicitement par `maxRevisions` si defini).
   */
  @Column({ name: 'correction_utilisee', type: 'boolean', default: false })
  correctionUtilisee!: boolean;

  @Column({ name: 'numero_version_courante', type: 'int', default: 0 })
  numeroVersionCourante!: number;

  @Column({ name: 'nombre_revisions', type: 'int', default: 0 })
  nombreRevisions!: number;

  /**
   * Plafond contractuel explicite de revisions si defini sur la livraison
   * (null = pas de plafond arbitraire selon les regles Kianja RG1-RG12).
   */
  @Column({ name: 'max_revisions', type: 'int', nullable: true })
  maxRevisions?: number | null;

  /**
   * Brouillon en cours de preparation par l'etudiant (initial ou nouvelle
   * version apres demande de correction), masque pour le client jusqu'a
   * soumission officielle.
   */
  @Column({ name: 'brouillon_donnees', type: 'jsonb', nullable: true })
  brouillonDonnees?: BrouillonLivraison | null;

  @Column({
    name: 'historique',
    type: 'jsonb',
    default: () => "'[]'::jsonb",
  })
  historique!: VersionLivraison[];

  @OneToMany(() => LivraisonVersion, (version) => version.livraison)
  versions?: LivraisonVersion[];

  @OneToMany(() => Evaluation, (evaluation) => evaluation.livraison)
  evaluations!: Evaluation[];

  @CreateDateColumn({ name: 'date_livraison', type: 'timestamptz' })
  dateLivraison!: Date;

  @Column({
    name: 'date_derniere_soumission',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  dateDerniereSoumission!: Date;

  @Column({ name: 'date_validation', type: 'timestamptz', nullable: true })
  dateValidation?: Date | null;

  @UpdateDateColumn({ name: 'date_maj', type: 'timestamptz' })
  dateMaj!: Date;
}
