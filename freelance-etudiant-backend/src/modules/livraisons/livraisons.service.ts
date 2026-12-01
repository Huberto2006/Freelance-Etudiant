import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";

import { InjectRepository } from "@nestjs/typeorm";
import { QueryFailedError, Repository } from "typeorm";

import { Livraison } from "./entities/livraison.entity";
import { LivraisonVersion } from "./entities/livraison-version.entity";
import type { BrouillonLivraison } from "./entities/livraison.entity";
import { Candidature } from "../candidatures/entities/candidature.entity";
import { Mission } from "../missions/entities/mission.entity";
import { StatutMission } from "../missions/enums/statut-mission.enum";

import {
  CreerLivraisonDto,
  DemanderCorrectionDto,
  SauvegarderBrouillonLivraisonDto,
} from "./dto/livraison.dto";

import { StatutLivraison } from "./enums/statut-livraison.enum";
import { StatutVersionLivraison } from "./enums/statut-version-livraison.enum";
import { LivraisonWorkflow } from "./livraison-workflow";

import { CandidaturesService } from "../candidatures/candidatures.service";
import { NotificationsService } from "../notifications/notifications.service";
import { TypeNotification } from "../notifications/enums/type-notification.enum";
import { PaiementsService } from "../paiements/paiements.service";
import { EmailsService } from "../emails/emails.service";

@Injectable()
export class LivraisonsService {
  private readonly logger = new Logger(LivraisonsService.name);

  constructor(
    @InjectRepository(Livraison)
    private readonly repo: Repository<Livraison>,

    private readonly candidaturesService: CandidaturesService,

    private readonly notificationsService: NotificationsService,

    private readonly paiementsService: PaiementsService,

    private readonly emailsService: EmailsService,
  ) {}

  // ============================================================
  // DÉPOSER OU CORRIGER UNE LIVRAISON
  // ============================================================

  async creer(
    candidatureId: string,
    etudiantId: string,
    dto: CreerLivraisonDto,
  ): Promise<Livraison> {
    const candidature = await this.candidaturesService.findOne(candidatureId);
    if (candidature.etudiantId !== etudiantId) {
      throw new ForbiddenException(
        "Vous ne pouvez livrer que vos propres candidatures.",
      );
    }

    this.verifierLienLivrable(dto);

    let saved: Livraison;
    try {
      saved = await this.repo.manager.transaction(async (manager) => {
        // Même ordre de verrouillage que l'acceptation d'une candidature :
        // mission, candidature, puis livraison.
        const mission = await manager.findOne(Mission, {
          where: { id: candidature.missionId },
          lock: { mode: "pessimistic_write" },
        });
        if (!mission) {
          throw new NotFoundException("Mission introuvable.");
        }

        const candidatureVerrouillee = await manager.findOne(Candidature, {
          where: { id: candidatureId },
          lock: { mode: "pessimistic_write" },
        });
        if (!candidatureVerrouillee) {
          throw new NotFoundException("Candidature introuvable.");
        }
        if (candidatureVerrouillee.etudiantId !== etudiantId) {
          throw new ForbiddenException(
            "Vous ne pouvez livrer que vos propres candidatures.",
          );
        }
        this.candidaturesService.assertCandidatureAcceptee(
          candidatureVerrouillee,
        );
        if (mission.statut !== StatutMission.EN_COURS) {
          throw new ConflictException(
            "La mission n'est plus en cours : aucune livraison ne peut être déposée.",
          );
        }

        const existante = await manager.findOne(Livraison, {
          where: { candidatureId },
          lock: { mode: "pessimistic_write" },
        });

        if (existante) {
          LivraisonWorkflow.assertPeutSoumettre(existante.statut);
        }

        const livraison =
          existante ??
          manager.create(Livraison, {
            candidatureId,
            statut: StatutLivraison.BROUILLON,
            correctionUtilisee: false,
            nombreRevisions: 0,
            numeroVersionCourante: 0,
            historique: [],
          });
        const numeroVersion =
          livraison.numeroVersionCourante ?? 0;
        const dateSoumission = new Date();

        this.appliquerNouvelleVersion(livraison, dto);
        livraison.statut =
          LivraisonWorkflow.statutApresSoumission(numeroVersion);
        livraison.numeroVersionCourante = numeroVersion + 1;
        livraison.dateDerniereSoumission = dateSoumission;
        livraison.brouillonDonnees = null;
        livraison.commentaireCorrection = undefined;
        livraison.piecesJointesCorrection = null;
        livraison.correctionUtilisee =
          (livraison.nombreRevisions ?? 0) > 0;

        const savedLivraison = await manager.save(Livraison, livraison);
        await manager.save(
          LivraisonVersion,
          manager.create(LivraisonVersion, {
            livraisonId: savedLivraison.id,
            numeroVersion: savedLivraison.numeroVersionCourante,
            auteurId: etudiantId,
            methode: this.determinerMethode(dto),
            fichierUrl: dto.fichierUrl ?? null,
            piecesJointes: dto.piecesJointes ?? null,
            lienLivrable: dto.lienLivrable?.trim() || null,
            plateforme: this.normaliserPlateforme(dto.plateforme),
            branche: dto.branche?.trim() || null,
            commentaireSoumission: dto.commentaireLivraison?.trim() || null,
            statut: StatutVersionLivraison.SOUMISE,
            dateSoumission,
          }),
        );

        return savedLivraison;
      });
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error as QueryFailedError & { driverError?: { code?: string } })
          .driverError?.code === "23505"
      ) {
        throw new ConflictException(
          "Une livraison existe déjà pour cette candidature.",
        );
      }
      throw error;
    }

    // Les effets secondaires partent après le commit : une seule requête
    // gagnante peut notifier le client, y compris pour la correction.
    await this.notificationsService.creer({
      destinataireId: candidature.mission.clientId,
      type:
        saved.numeroVersionCourante > 1
          ? TypeNotification.LIVRAISON_RESOUMISE
          : TypeNotification.LIVRAISON_DEPOSEE,
      titre:
        saved.numeroVersionCourante > 1
          ? "Livraison resoumise"
          : "Livraison déposée",
      message: `Une livraison a été déposée pour "${candidature.mission.titre}".`,
      lienUrl: `/tableau-de-bord/livraisons?candidature=${encodeURIComponent(candidatureId)}`,
    });

    void this.emailsService
      .sendNouvelleLivraisonClient({
        email: candidature.mission.client?.utilisateur?.email,
        nomClient: candidature.mission.client?.utilisateur?.nom,
        titre: candidature.mission.titre,
        nomEtudiant: candidature.etudiant?.utilisateur?.nom ?? 'Étudiant',
        date: saved.dateDerniereSoumission,
        routeKianja: `/tableau-de-bord/livraisons?candidature=${encodeURIComponent(candidatureId)}`,
      })
      .catch((error) => {
        this.logger.error(
          `Échec d'envoi de l'email de nouvelle livraison ${saved.id} : ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      });

    return saved;
  }

  async sauvegarderBrouillon(
    candidatureId: string,
    etudiantId: string,
    dto: SauvegarderBrouillonLivraisonDto,
  ): Promise<Livraison> {
    const candidature = await this.candidaturesService.findOne(candidatureId);
    if (candidature.etudiantId !== etudiantId) {
      throw new ForbiddenException(
        "Vous ne pouvez livrer que vos propres candidatures.",
      );
    }

    this.verifierLienLivrable(dto);

    return this.repo.manager.transaction(async (manager) => {
      const mission = await manager.findOne(Mission, {
        where: { id: candidature.missionId },
        lock: { mode: "pessimistic_write" },
      });
      if (!mission) {
        throw new NotFoundException("Mission introuvable.");
      }

      const candidatureVerrouillee = await manager.findOne(Candidature, {
        where: { id: candidatureId },
        lock: { mode: "pessimistic_write" },
      });
      if (!candidatureVerrouillee) {
        throw new NotFoundException("Candidature introuvable.");
      }
      if (candidatureVerrouillee.etudiantId !== etudiantId) {
        throw new ForbiddenException(
          "Vous ne pouvez livrer que vos propres candidatures.",
        );
      }
      this.candidaturesService.assertCandidatureAcceptee(candidatureVerrouillee);
      if (mission.statut !== StatutMission.EN_COURS) {
        throw new ConflictException(
          "La mission n'est plus en cours : aucun brouillon ne peut être enregistré.",
        );
      }

      let livraison = await manager.findOne(Livraison, {
        where: { candidatureId },
        lock: { mode: "pessimistic_write" },
      });
      if (livraison) {
        LivraisonWorkflow.assertPeutSauvegarderBrouillon(livraison.statut);
      } else {
        livraison = manager.create(Livraison, {
          candidatureId,
          statut: StatutLivraison.BROUILLON,
          correctionUtilisee: false,
          nombreRevisions: 0,
          numeroVersionCourante: 0,
          historique: [],
        });
      }

      livraison.brouillonDonnees = {
        ...this.donneesBrouillon(dto),
        dateMaj: new Date().toISOString(),
      };
      return manager.save(Livraison, livraison);
    });
  }

  private verifierLienLivrable(
    dto: CreerLivraisonDto | SauvegarderBrouillonLivraisonDto,
  ): void {
    if (!dto.lienLivrable) return;
    const plateforme = dto.plateforme?.toLowerCase();
    const url = dto.lienLivrable.trim();
    const estGitHub = /^https?:\/\/(www\.)?github\.com\//i.test(url);
    const estGitLab = /^https?:\/\/(www\.)?gitlab\.com\//i.test(url);

    if (
      (plateforme === "github" && !estGitHub) ||
      (plateforme === "gitlab" && !estGitLab) ||
      (!plateforme && !estGitHub && !estGitLab)
    ) {
      throw new BadRequestException(
        "Le lien ne correspond pas à la plateforme sélectionnée.",
      );
    }
  }

  private donneesBrouillon(
    dto: SauvegarderBrouillonLivraisonDto,
  ): Omit<BrouillonLivraison, "dateMaj"> {
    return {
      fichierUrl: dto.fichierUrl ?? null,
      piecesJointes: dto.piecesJointes ?? null,
      lienLivrable: dto.lienLivrable?.trim() || null,
      plateforme: this.normaliserPlateforme(dto.plateforme),
      branche: dto.branche?.trim() || null,
      commentaireLivraison: dto.commentaireLivraison?.trim() || null,
    };
  }

  private determinerMethode(
    dto: CreerLivraisonDto,
  ): 'depot' | 'fichiers' | 'mixte' | null {
    const aDepot = Boolean(dto.lienLivrable?.trim());
    const aFichiers = Boolean(dto.fichierUrl || dto.piecesJointes?.length);
    if (aDepot && aFichiers) return 'mixte';
    if (aDepot) return 'depot';
    if (aFichiers) return 'fichiers';
    return null;
  }

  private normaliserPlateforme(
    plateforme?: 'github' | 'gitlab',
  ): 'github' | 'gitlab' | undefined {
    const valeur = plateforme?.toLowerCase();
    return valeur === 'github' || valeur === 'gitlab'
      ? valeur
      : undefined;
  }

  private appliquerNouvelleVersion(
    livraison: Livraison,
    dto: CreerLivraisonDto,
  ): void {
    livraison.fichierUrl = dto.fichierUrl;
    livraison.lienLivrable = dto.lienLivrable?.trim() || undefined;
    livraison.plateforme = this.normaliserPlateforme(dto.plateforme) ?? null;
    livraison.branche = dto.branche?.trim() || undefined;
    livraison.piecesJointes = dto.piecesJointes ?? null;
    livraison.commentaireLivraison =
      dto.commentaireLivraison?.trim() || undefined;
  }

  // ============================================================
  // TROUVER UNE LIVRAISON
  // ============================================================

  async findOne(id: string): Promise<Livraison> {
    const livraison = await this.repo.findOne({
      where: {
        id,
      },

      relations: [
        "candidature",
        "candidature.mission",
        "candidature.mission.client",
        "candidature.mission.client.utilisateur",
        "candidature.etudiant",
        "candidature.etudiant.utilisateur",
        // Evaluations liees a cette livraison : permet au frontend de
        // savoir si l'evaluation obligatoire a deja ete effectuee.
        "evaluations",
        "versions",
      ],
    });

    if (!livraison) {
      throw new NotFoundException(
        "Livraison introuvable.",
      );
    }

    return livraison;
  }

  // ============================================================
  // TROUVER POUR UTILISATEUR
  // ============================================================

  async findOneForUser(
    id: string,
    userId: string,
  ): Promise<Livraison> {
    const livraison = await this.findOne(id);

    const etudiantUtilisateurId =
      livraison.candidature.etudiant.utilisateurId;

    const clientUtilisateurId =
      livraison.candidature.mission.clientId;

    const estEtudiantProprietaire =
      etudiantUtilisateurId === userId;

    const estClientProprietaire =
      clientUtilisateurId === userId;

    if (
      !estEtudiantProprietaire &&
      !estClientProprietaire
    ) {
      throw new ForbiddenException(
        "Vous n'êtes pas autorisé à consulter cette livraison.",
      );
    }

    if (estClientProprietaire) {
      if (livraison.statut === StatutLivraison.BROUILLON) {
        throw new NotFoundException("Livraison introuvable.");
      }
      livraison.brouillonDonnees = null;
    }

    return livraison;
  }

  // ============================================================
  // LIVRAISON D'UNE CANDIDATURE
  // ============================================================

  async findByCandidature(
    candidatureId: string,
  ): Promise<Livraison | null> {
    return this.repo.findOne({
      where: {
        candidatureId,
      },

      relations: [
        "candidature",
        "candidature.mission",
        "candidature.mission.client",
        "candidature.mission.client.utilisateur",
        "candidature.etudiant",
        "candidature.etudiant.utilisateur",
        "evaluations",
      ],
    });
  }

  // ============================================================
  // LIVRAISONS ÉTUDIANT
  // ============================================================

  async findByEtudiant(
    etudiantId: string,
  ): Promise<Livraison[]> {
    return this.repo
      .createQueryBuilder("livraison")

      .innerJoinAndSelect(
        "livraison.candidature",
        "candidature",
      )

      .innerJoinAndSelect(
        "candidature.mission",
        "mission",
      )

      .leftJoinAndSelect(
        "mission.client",
        "client",
      )

      .leftJoinAndSelect(
        "client.utilisateur",
        "clientUtilisateur",
      )

      .leftJoinAndSelect(
        "candidature.etudiant",
        "etudiant",
      )

      .leftJoinAndSelect(
        "etudiant.utilisateur",
        "etudiantUtilisateur",
      )

      // Evaluations : permet au frontend d'afficher l'etat
      // "evaluation effectuee" du workflow de fin de projet.
      .leftJoinAndSelect(
        "livraison.evaluations",
        "evaluation",
      )

      .where(
        "candidature.etudiantId = :etudiantId",
        {
          etudiantId,
        },
      )

      .orderBy(
        "livraison.dateLivraison",
        "DESC",
      )

      .getMany();
  }

  // ============================================================
  // LIVRAISONS CLIENT
  // ============================================================

  async findByClient(
    clientId: string,
  ): Promise<Livraison[]> {
    return this.repo
      .createQueryBuilder("livraison")

      .innerJoinAndSelect(
        "livraison.candidature",
        "candidature",
      )

      .innerJoinAndSelect(
        "candidature.mission",
        "mission",
      )

      .leftJoinAndSelect(
        "mission.client",
        "client",
      )

      .leftJoinAndSelect(
        "client.utilisateur",
        "clientUtilisateur",
      )

      .leftJoinAndSelect(
        "candidature.etudiant",
        "etudiant",
      )

      .leftJoinAndSelect(
        "etudiant.utilisateur",
        "etudiantUtilisateur",
      )

      // Evaluations : permet au frontend d'afficher l'etat
      // "evaluation effectuee" du workflow de fin de projet.
      .leftJoinAndSelect(
        "livraison.evaluations",
        "evaluationClient",
      )

      .where(
        "mission.clientId = :clientId",
        {
          clientId,
        },
      )

      .andWhere("livraison.statut != :statutBrouillon", {
        statutBrouillon: StatutLivraison.BROUILLON,
      })

      .orderBy(
        "livraison.dateLivraison",
        "DESC",
      )

      .getMany()
      .then((livraisons) =>
        livraisons.map((livraison) => {
          livraison.brouillonDonnees = null;
          return livraison;
        }),
      );
  }

  // ============================================================
  // VALIDER UNE LIVRAISON
  // ============================================================

  async valider(
    id: string,
    clientId: string,
  ): Promise<Livraison> {
    const livraison = await this.findOne(id);

    // Vérifier que la livraison appartient bien
    // à une mission du client connecté.
    if (
      livraison.candidature.mission.clientId !==
      clientId
    ) {
      throw new ForbiddenException(
        "Vous ne pouvez valider que les livraisons de vos propres missions.",
      );
    }

    const saved = await this.repo.manager.transaction(async (manager) => {
      const livraisonVerrouillee = await manager.findOne(Livraison, {
        where: { id },
        lock: { mode: "pessimistic_write" },
      });
      if (!livraisonVerrouillee) {
        throw new NotFoundException("Livraison introuvable.");
      }

      LivraisonWorkflow.assertPeutValider(livraisonVerrouillee.statut);
      const dateValidation = new Date();
      livraisonVerrouillee.statut = StatutLivraison.VALIDEE;
      livraisonVerrouillee.dateValidation = dateValidation;
      livraisonVerrouillee.brouillonDonnees = null;

      const version = await manager.findOne(LivraisonVersion, {
        where: { livraisonId: id },
        order: { numeroVersion: "DESC" },
        lock: { mode: "pessimistic_write" },
      });
      if (version) {
        version.statut = StatutVersionLivraison.ACCEPTEE;
        version.decideurId = clientId;
        version.dateDecision = dateValidation;
        await manager.save(LivraisonVersion, version);
      }

      return manager.save(Livraison, livraisonVerrouillee);
    });

    livraison.statut = saved.statut;
    livraison.dateValidation = saved.dateValidation;

    // ============================================================
    // RG (fin de projet, modele sequestre) : le paiement a pu etre
    // effectue et confirme AVANT cette validation (des l'acceptation de
    // la candidature, voir PaiementsService.creer). La validation de la
    // livraison est donc desormais l'evenement qui LIBERE les fonds
    // deja confirmes, le cas echeant (libererSiConfirmee ne fait rien
    // si aucun paiement CONFIRMEE n'existe encore pour cette
    // candidature — le client pourra alors payer apres coup, et
    // PaiementsService.marquerConfirmee liberera immediatement puisque
    // la livraison est deja validee a ce moment-la).
    // La mission n'est PAS marquee TERMINEE ici : elle le sera
    // uniquement apres l'evaluation (voir EvaluationsService.create),
    // une fois les trois conditions reunies : livraison validee +
    // paiement confirme + evaluation effectuee.
    // ============================================================

    // Notification à l'étudiant
    await this.notificationsService.creer({
      destinataireId:
        livraison.candidature.etudiant
          .utilisateurId,

      type: TypeNotification.LIVRAISON_VALIDEE,

      titre: "Livraison validée",

      message: `Votre livraison pour "${livraison.candidature.mission.titre}" a été validée.`,

      lienUrl: `/tableau-de-bord/livraisons?candidature=${encodeURIComponent(livraison.candidatureId)}`,
    });

    // Libere les fonds si un paiement a deja ete confirme avant cette
    // validation (ordre A du modele sequestre). Si aucun paiement
    // confirme n'existe encore, cette fonction ne fait rien : la
    // liberation se fera depuis PaiementsService.marquerConfirmee au
    // moment ou le client paiera (ordre B).
    await this.paiementsService.libererSiConfirmee(
      livraison.candidatureId,
    );

    return saved;
  }

  // ============================================================
  // DEMANDER UNE CORRECTION
  // ============================================================

  async demanderCorrection(
    id: string,
    clientId: string,
    dto: DemanderCorrectionDto,
  ): Promise<Livraison> {
    const livraison = await this.findOne(id);

    // Vérifier que la livraison appartient bien
    // à une mission du client connecté.
    if (
      livraison.candidature.mission.clientId !==
      clientId
    ) {
      throw new ForbiddenException(
        "Vous ne pouvez traiter que les livraisons de vos propres missions.",
      );
    }

    const saved = await this.repo.manager.transaction(async (manager) => {
      const livraisonVerrouillee = await manager.findOne(Livraison, {
        where: { id },
        lock: { mode: "pessimistic_write" },
      });
      if (!livraisonVerrouillee) {
        throw new NotFoundException("Livraison introuvable.");
      }

      LivraisonWorkflow.assertPeutDemanderCorrection(
        livraisonVerrouillee.statut,
        livraisonVerrouillee.nombreRevisions ?? 0,
        livraisonVerrouillee.maxRevisions,
      );

      const dateDecision = new Date();
      const version = await manager.findOne(LivraisonVersion, {
        where: { livraisonId: id },
        order: { numeroVersion: "DESC" },
        lock: { mode: "pessimistic_write" },
      });
      if (version) {
        version.statut = StatutVersionLivraison.CORRECTION_DEMANDEE;
        version.commentaireCorrection = dto.commentaireCorrection.trim();
        version.piecesJointesCorrection = dto.piecesJointes ?? null;
        version.decideurId = clientId;
        version.dateDecision = dateDecision;
        await manager.save(LivraisonVersion, version);
      }

      livraisonVerrouillee.historique = [
        ...(livraisonVerrouillee.historique ?? []),
        {
          fichierUrl: livraisonVerrouillee.fichierUrl ?? null,
          piecesJointes: livraisonVerrouillee.piecesJointes ?? null,
          lienLivrable: livraisonVerrouillee.lienLivrable ?? null,
          plateforme: livraisonVerrouillee.plateforme ?? null,
          branche: livraisonVerrouillee.branche ?? null,
          commentaireLivraison:
            livraisonVerrouillee.commentaireLivraison ?? null,
          statut: StatutLivraison.CORRECTION_DEMANDEE,
          commentaireCorrection: dto.commentaireCorrection.trim(),
          piecesJointesCorrection: dto.piecesJointes ?? null,
          dateLivraison: livraisonVerrouillee.dateLivraison,
          dateDerniereSoumission:
            livraisonVerrouillee.dateDerniereSoumission,
          dateValidation: null,
          dateArchive: dateDecision,
        },
      ];
      livraisonVerrouillee.statut =
        StatutLivraison.CORRECTION_DEMANDEE;
      livraisonVerrouillee.commentaireCorrection =
        dto.commentaireCorrection.trim();
      livraisonVerrouillee.piecesJointesCorrection =
        dto.piecesJointes ?? null;
      livraisonVerrouillee.nombreRevisions =
        (livraisonVerrouillee.nombreRevisions ?? 0) + 1;
      livraisonVerrouillee.correctionUtilisee = true;

      return manager.save(Livraison, livraisonVerrouillee);
    });

    livraison.statut = saved.statut;
    livraison.commentaireCorrection = saved.commentaireCorrection;
    livraison.piecesJointesCorrection = saved.piecesJointesCorrection;
    livraison.nombreRevisions = saved.nombreRevisions;
    livraison.correctionUtilisee = saved.correctionUtilisee;
    livraison.historique = saved.historique;

    // Notification à l'étudiant
    await this.notificationsService.creer({
      destinataireId:
        livraison.candidature.etudiant
          .utilisateurId,

      type: TypeNotification.CORRECTION_DEMANDEE,

      titre: "Correction demandée",

      message: `Une correction a été demandée pour "${livraison.candidature.mission.titre}".`,

      lienUrl: `/tableau-de-bord/livraisons?candidature=${encodeURIComponent(livraison.candidatureId)}`,
    });

    return saved;
  }

  // ============================================================
  // VÉRIFIER SI LA LIVRAISON EST VALIDÉE
  // ============================================================

  assertLivraisonValidee(
    livraison: Livraison,
  ): void {
    if (
      livraison.statut !==
      StatutLivraison.VALIDEE
    ) {
      throw new BadRequestException(
        "Le projet ne peut être évalué qu'après validation de la livraison.",
      );
    }
  }
}