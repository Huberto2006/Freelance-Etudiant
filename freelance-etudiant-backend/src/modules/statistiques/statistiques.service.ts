import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Utilisateur } from '../users/entities/utilisateur.entity';
import { Mission } from '../missions/entities/mission.entity';
import { Candidature } from '../candidatures/entities/candidature.entity';
import { Livraison } from '../livraisons/entities/livraison.entity';
import { Transaction } from '../paiements/entities/transaction.entity';
import { Notification } from '../notifications/entities/notification.entity';
import { Role } from '../../common/enums/role.enum';
import { StatutMission } from '../missions/enums/statut-mission.enum';
import { StatutCandidature } from '../candidatures/enums/statut-candidature.enum';
import { StatutTransaction } from '../paiements/enums/statut-transaction.enum';

type LigneStatut = { statut: string; total: string };

function nombre(valeur: string | number | null | undefined): number {
  return Number(valeur ?? 0);
}

function lignesParStatut(lignes: LigneStatut[]): Record<string, number> {
  return Object.fromEntries(lignes.map((ligne) => [ligne.statut, nombre(ligne.total)]));
}

@Injectable()
export class StatistiquesService {
  constructor(
    @InjectRepository(Utilisateur)
    private readonly utilisateurRepo: Repository<Utilisateur>,
    @InjectRepository(Mission)
    private readonly missionRepo: Repository<Mission>,
    @InjectRepository(Candidature)
    private readonly candidatureRepo: Repository<Candidature>,
    @InjectRepository(Livraison)
    private readonly livraisonRepo: Repository<Livraison>,
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    @InjectRepository(Notification)
    private readonly notificationRepo: Repository<Notification>,
  ) {}

  async tableauDeBordAdmin() {
    const [etudiants, clients, administrateurs, aDefinir, nombreUtilisateurs] =
      await Promise.all([
        this.utilisateurRepo.count({ where: { role: Role.ETUDIANT } }),
        this.utilisateurRepo.count({ where: { role: Role.CLIENT } }),
        this.utilisateurRepo.count({ where: { role: Role.ADMIN } }),
        this.utilisateurRepo.count({ where: { role: Role.A_DEFINIR } }),
        this.utilisateurRepo.count(),
      ]);

    const [
      transactionsParStatut,
      missionsParStatut,
      candidaturesParStatut,
      livraisonsParStatut,
      repartitionParCategorie,
    ] = await Promise.all([
      this.transactionRepo
        .createQueryBuilder('transaction')
        .select('transaction.statut', 'statut')
        .addSelect('COUNT(transaction.id)', 'total')
        .addSelect('COALESCE(SUM(transaction.montant), 0)', 'montant')
        .groupBy('transaction.statut')
        .getRawMany<{ statut: string; total: string; montant: string }>(),
      this.missionRepo
        .createQueryBuilder('mission')
        .select('mission.statut', 'statut')
        .addSelect('COUNT(mission.id)', 'total')
        .groupBy('mission.statut')
        .getRawMany<LigneStatut>(),
      this.candidatureRepo
        .createQueryBuilder('candidature')
        .select('candidature.statut', 'statut')
        .addSelect('COUNT(candidature.id)', 'total')
        .groupBy('candidature.statut')
        .getRawMany<LigneStatut>(),
      this.livraisonRepo
        .createQueryBuilder('livraison')
        .select('livraison.statut', 'statut')
        .addSelect('COUNT(livraison.id)', 'total')
        .groupBy('livraison.statut')
        .getRawMany<LigneStatut>(),
      this.missionRepo
        .createQueryBuilder('mission')
        .select('mission.categorie', 'categorie')
        .addSelect('COUNT(mission.id)', 'total')
        .groupBy('mission.categorie')
        .getRawMany<{ categorie: string; total: string }>(),
    ]);

    const montantsParStatut = Object.fromEntries(
      transactionsParStatut.map((ligne) => [ligne.statut, nombre(ligne.montant)]),
    );
    const volumeAffairesGlobal =
      (montantsParStatut[StatutTransaction.CONFIRMEE] ?? 0) +
      (montantsParStatut[StatutTransaction.LIBEREE] ?? 0);

    return {
      nombreInscrits: {
        etudiants,
        clients,
        administrateurs,
        aDefinir,
        total: nombreUtilisateurs,
      },
      volumeAffairesGlobal,
      transactions: {
        total: transactionsParStatut.reduce((somme, ligne) => somme + nombre(ligne.total), 0),
        parStatut: lignesParStatut(transactionsParStatut),
        montantsParStatut,
        montantConfirme: montantsParStatut[StatutTransaction.CONFIRMEE] ?? 0,
        montantLibere: montantsParStatut[StatutTransaction.LIBEREE] ?? 0,
      },
      repartitionMissionsParCategorie: repartitionParCategorie.map((ligne) => ({
        categorie: ligne.categorie,
        total: nombre(ligne.total),
      })),
      missions: {
        total: Object.values(lignesParStatut(missionsParStatut)).reduce(
          (somme, total) => somme + total,
          0,
        ),
        terminees: nombre(missionsParStatut.find((ligne) => ligne.statut === StatutMission.TERMINEE)?.total),
        parStatut: lignesParStatut(missionsParStatut),
      },
      candidatures: {
        total: candidaturesParStatut.reduce((somme, ligne) => somme + nombre(ligne.total), 0),
        parStatut: lignesParStatut(candidaturesParStatut),
      },
      livraisons: {
        total: livraisonsParStatut.reduce((somme, ligne) => somme + nombre(ligne.total), 0),
        parStatut: lignesParStatut(livraisonsParStatut),
      },
    };
  }

  async tableauDeBordEtudiant(etudiantId: string) {
    const candidatures = await this.candidatureRepo.find({ where: { etudiantId } });
    const totalCandidatures = candidatures.length;
    const candidaturesAcceptees = candidatures.filter(
      (candidature) => candidature.statut === StatutCandidature.ACCEPTEE,
    ).length;
    const tauxAcceptation =
      totalCandidatures > 0 ? candidaturesAcceptees / totalCandidatures : 0;

    const [travailActif, paiementsParStatut, revenusParMois] = await Promise.all([
      this.candidatureRepo
        .createQueryBuilder('candidature')
        .innerJoin('candidature.mission', 'mission')
        .select(
          'COUNT(DISTINCT CASE WHEN mission.statut IS DISTINCT FROM :terminee THEN candidature.id END)',
          'enCours',
        )
        .addSelect(
          'COUNT(DISTINCT CASE WHEN mission.statut = :terminee THEN candidature.id END)',
          'terminees',
        )
        .where('candidature.etudiantId = :etudiantId', { etudiantId })
        .andWhere('candidature.statut = :acceptee', {
          acceptee: StatutCandidature.ACCEPTEE,
        })
        .setParameter('terminee', StatutMission.TERMINEE)
        .getRawOne<{ enCours: string; terminees: string }>(),
      this.transactionRepo
        .createQueryBuilder('transaction')
        .select('transaction.statut', 'statut')
        .addSelect('COALESCE(SUM(transaction.montant), 0)', 'montant')
        .where('transaction.etudiantId = :etudiantId', { etudiantId })
        .andWhere('transaction.statut IN (:...statuts)', {
          statuts: [StatutTransaction.CONFIRMEE, StatutTransaction.LIBEREE],
        })
        .groupBy('transaction.statut')
        .getRawMany<{ statut: string; montant: string }>(),
      this.transactionRepo
        .createQueryBuilder('transaction')
        .select("TO_CHAR(transaction.dateLiberation, 'YYYY-MM')", 'mois')
        .addSelect('COALESCE(SUM(transaction.montant), 0)', 'revenu')
        .where('transaction.etudiantId = :etudiantId', { etudiantId })
        .andWhere('transaction.statut = :liberee', {
          liberee: StatutTransaction.LIBEREE,
        })
        .andWhere('transaction.dateLiberation IS NOT NULL')
        .groupBy('mois')
        .orderBy('mois', 'ASC')
        .getRawMany<{ mois: string; revenu: string }>(),
    ]);

    const montants = Object.fromEntries(
      paiementsParStatut.map((ligne) => [ligne.statut, nombre(ligne.montant)]),
    );
    const montantConfirme = montants[StatutTransaction.CONFIRMEE] ?? 0;
    const montantLibere = montants[StatutTransaction.LIBEREE] ?? 0;

    return {
      revenusMensuels: revenusParMois.map((ligne) => ({
        mois: ligne.mois,
        revenu: nombre(ligne.revenu),
      })),
      revenus: {
        confirmes: montantConfirme,
        liberes: montantLibere,
        total: montantConfirme + montantLibere,
      },
      tauxAcceptationCandidatures: Number((tauxAcceptation * 100).toFixed(1)),
      missionsEnCours: nombre(travailActif?.enCours),
      missionsTerminees: nombre(travailActif?.terminees),
      totalCandidatures,
      candidaturesAcceptees,
      candidaturesEnAttente: candidatures.filter(
        (candidature) => candidature.statut === StatutCandidature.EN_ATTENTE,
      ).length,
    };
  }

  async tableauDeBordClient(clientId: string) {
    const [
      missionsPubliees,
      candidaturesRecues,
      commandes,
      montantsDepenses,
      depensesMensuelles,
      echeances,
      nombreNotifications,
      notificationsNonLues,
      notificationsRecentes,
    ] = await Promise.all([
      this.missionRepo.count({ where: { clientId } }),
      this.candidatureRepo
        .createQueryBuilder('candidature')
        .innerJoin('candidature.mission', 'mission')
        .where('mission.clientId = :clientId', { clientId })
        .getCount(),
      this.candidatureRepo
        .createQueryBuilder('candidature')
        .innerJoin('candidature.mission', 'mission')
        .select(
          'COUNT(DISTINCT CASE WHEN candidature.statut = :acceptee AND mission.statut IS DISTINCT FROM :terminee THEN candidature.id END)',
          'enCours',
        )
        .addSelect(
          'COUNT(DISTINCT CASE WHEN candidature.statut = :acceptee AND mission.statut = :terminee THEN candidature.id END)',
          'terminees',
        )
        .where('mission.clientId = :clientId', { clientId })
        .setParameters({
          acceptee: StatutCandidature.ACCEPTEE,
          terminee: StatutMission.TERMINEE,
        })
        .getRawOne<{ enCours: string; terminees: string }>(),
      this.transactionRepo
        .createQueryBuilder('transaction')
        .select(
          'COALESCE(SUM(CASE WHEN transaction.statut = :confirmee THEN transaction.montant ELSE 0 END), 0)',
          'confirmees',
        )
        .addSelect(
          'COALESCE(SUM(CASE WHEN transaction.statut = :liberee THEN transaction.montant ELSE 0 END), 0)',
          'liberees',
        )
        .where('transaction.clientId = :clientId', { clientId })
        .andWhere('transaction.statut IN (:...statuts)', {
          statuts: [StatutTransaction.CONFIRMEE, StatutTransaction.LIBEREE],
        })
        .setParameters({
          confirmee: StatutTransaction.CONFIRMEE,
          liberee: StatutTransaction.LIBEREE,
        })
        .getRawOne<{ confirmees: string; liberees: string }>(),
      this.transactionRepo
        .createQueryBuilder('transaction')
        .select("TO_CHAR(transaction.dateConfirmation, 'YYYY-MM')", 'mois')
        .addSelect('COALESCE(SUM(transaction.montant), 0)', 'montant')
        .where('transaction.clientId = :clientId', { clientId })
        .andWhere('transaction.statut IN (:...statuts)', {
          statuts: [StatutTransaction.CONFIRMEE, StatutTransaction.LIBEREE],
        })
        .andWhere('transaction.dateConfirmation IS NOT NULL')
        .groupBy('mois')
        .orderBy('mois', 'ASC')
        .getRawMany<{ mois: string; montant: string }>(),
      this.missionRepo
        .createQueryBuilder('mission')
        .where('mission.clientId = :clientId', { clientId })
        .andWhere('mission.dateLimite >= CURRENT_DATE')
        .andWhere('mission.statut = :statut', { statut: StatutMission.OUVERTE })
        .orderBy('mission.dateLimite', 'ASC')
        .take(10)
        .getMany(),
      this.notificationRepo.count({ where: { destinataireId: clientId } }),
      this.notificationRepo.count({ where: { destinataireId: clientId, estLue: false } }),
      this.notificationRepo.find({
        where: { destinataireId: clientId },
        select: ['id', 'type', 'titre', 'message', 'lienUrl', 'estLue', 'dateCreation'],
        order: { dateCreation: 'DESC' },
        take: 5,
      }),
    ]);

    const depensesConfirmees = nombre(montantsDepenses?.confirmees);
    const depensesLiberees = nombre(montantsDepenses?.liberees);
    const commandesEnCours = nombre(commandes?.enCours);
    const commandesTerminees = nombre(commandes?.terminees);

    return {
      missionsPubliees,
      candidaturesRecues,
      commandes: {
        enCours: commandesEnCours,
        terminees: commandesTerminees,
        total: commandesEnCours + commandesTerminees,
      },
      depenses: {
        confirmees: depensesConfirmees,
        liberees: depensesLiberees,
        total: depensesConfirmees + depensesLiberees,
      },
      depensesMensuelles: depensesMensuelles.map((ligne) => ({
        mois: ligne.mois,
        montant: nombre(ligne.montant),
      })),
      echeances: echeances.map((mission) => ({
        missionId: mission.id,
        titre: mission.titre,
        dateLimite: mission.dateLimite,
        statut: mission.statut,
      })),
      notifications: {
        total: nombreNotifications,
        nonLues: notificationsNonLues,
        recentes: notificationsRecentes,
      },
    };
  }
}
