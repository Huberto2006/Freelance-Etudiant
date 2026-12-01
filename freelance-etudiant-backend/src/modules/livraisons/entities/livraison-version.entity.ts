import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { Livraison, PieceJointeLivraison } from './livraison.entity';
import { Utilisateur } from '../../users/entities/utilisateur.entity';
import { StatutVersionLivraison } from '../enums/statut-version-livraison.enum';

/**
 * Version immuable d'une livraison soumise par l'etudiant (V1, V2, V3...).
 * Chaque soumission officielle cree une nouvelle entree ; la decision du
 * client (correction demandee ou acceptation) complete cette version sans
 * jamais ecraser les fichiers ni le commentaire de l'etudiant.
 */
@Entity('livraison_versions')
@Index('uq_livraison_versions_livraison_numero', ['livraisonId', 'numeroVersion'], {
  unique: true,
})
export class LivraisonVersion {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => Livraison, (livraison) => livraison.versions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'livraison_id' })
  livraison!: Livraison;

  @Column({ name: 'livraison_id', type: 'uuid' })
  livraisonId!: string;

  @Column({ name: 'numero_version', type: 'int' })
  numeroVersion!: number;

  @ManyToOne(() => Utilisateur, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'auteur_id' })
  auteur?: Utilisateur | null;

  @Column({ name: 'auteur_id', type: 'uuid', nullable: true })
  auteurId?: string | null;

  @Column({ name: 'methode', type: 'varchar', length: 20, nullable: true })
  methode?: 'depot' | 'fichiers' | 'mixte' | null;

  @Column({ name: 'fichier_url', type: 'varchar', length: 500, nullable: true })
  fichierUrl?: string | null;

  @Column({ name: 'pieces_jointes', type: 'jsonb', nullable: true })
  piecesJointes?: PieceJointeLivraison[] | null;

  @Column({ name: 'lien_livrable', type: 'varchar', length: 500, nullable: true })
  lienLivrable?: string | null;

  @Column({ name: 'plateforme', type: 'varchar', length: 20, nullable: true })
  plateforme?: 'github' | 'gitlab' | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  branche?: string | null;

  @Column({ name: 'commentaire_soumission', type: 'text', nullable: true })
  commentaireSoumission?: string | null;

  @Column({
    name: 'statut',
    type: 'enum',
    enum: StatutVersionLivraison,
    default: StatutVersionLivraison.SOUMISE,
  })
  statut!: StatutVersionLivraison;

  @Column({
    name: 'date_soumission',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  dateSoumission!: Date;

  @Column({ name: 'commentaire_correction', type: 'text', nullable: true })
  commentaireCorrection?: string | null;

  @Column({ name: 'pieces_jointes_correction', type: 'jsonb', nullable: true })
  piecesJointesCorrection?: PieceJointeLivraison[] | null;

  @ManyToOne(() => Utilisateur, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'decideur_id' })
  decideur?: Utilisateur | null;

  @Column({ name: 'decideur_id', type: 'uuid', nullable: true })
  decideurId?: string | null;

  @Column({ name: 'date_decision', type: 'timestamptz', nullable: true })
  dateDecision?: Date | null;

  @CreateDateColumn({ name: 'date_creation', type: 'timestamptz' })
  dateCreation!: Date;
}
