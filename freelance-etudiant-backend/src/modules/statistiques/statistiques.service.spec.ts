import { StatistiquesService } from './statistiques.service';
import { StatutCandidature } from '../candidatures/enums/statut-candidature.enum';
import { StatutMission } from '../missions/enums/statut-mission.enum';
import { StatutTransaction } from '../paiements/enums/statut-transaction.enum';

function queryBuilder(result: {
  rawOne?: unknown;
  rawMany?: unknown[];
  count?: number;
  many?: unknown[];
} = {}) {
  const builder: Record<string, jest.Mock> = {};
  for (const methode of [
    'select',
    'addSelect',
    'where',
    'andWhere',
    'innerJoin',
    'leftJoin',
    'groupBy',
    'orderBy',
    'take',
    'setParameter',
    'setParameters',
  ]) {
    builder[methode] = jest.fn().mockReturnValue(builder);
  }
  builder.getRawOne = jest.fn().mockResolvedValue(result.rawOne ?? null);
  builder.getRawMany = jest.fn().mockResolvedValue(result.rawMany ?? []);
  builder.getCount = jest.fn().mockResolvedValue(result.count ?? 0);
  builder.getMany = jest.fn().mockResolvedValue(result.many ?? []);
  return builder;
}

describe('StatistiquesService', () => {
  it('calcule les indicateurs client depuis les commandes, paiements et notifications réels', async () => {
    const candidatures = {
      createQueryBuilder: jest
        .fn()
        .mockReturnValueOnce(queryBuilder({ count: 4 }))
        .mockReturnValueOnce(
          queryBuilder({ rawOne: { enCours: '2', terminees: '1' } }),
        ),
    };
    const dateLimite = new Date('2026-12-10T00:00:00.000Z');
    const missions = {
      count: jest.fn().mockResolvedValue(3),
      createQueryBuilder: jest.fn().mockReturnValue(
        queryBuilder({
          many: [
            {
              id: 'mission-1',
              titre: 'Mission réelle',
              dateLimite,
              statut: 'ouverte',
            },
          ],
        }),
      ),
    };
    const transactions = {
      createQueryBuilder: jest
        .fn()
        .mockReturnValueOnce(
          queryBuilder({ rawOne: { confirmees: '1200.50', liberees: '700' } }),
        )
        .mockReturnValueOnce(
          queryBuilder({ rawMany: [{ mois: '2026-11', montant: '1900.50' }] }),
        ),
    };
    const notifications = {
      count: jest.fn().mockResolvedValueOnce(7).mockResolvedValueOnce(2),
      find: jest.fn().mockResolvedValue([{ id: 'notification-1', estLue: false }]),
    };
    const service = new StatistiquesService(
      {} as never,
      missions as never,
      candidatures as never,
      {} as never,
      transactions as never,
      notifications as never,
    );

    await expect(service.tableauDeBordClient('client-1')).resolves.toEqual({
      missionsPubliees: 3,
      candidaturesRecues: 4,
      commandes: { enCours: 2, terminees: 1, total: 3 },
      depenses: { confirmees: 1200.5, liberees: 700, total: 1900.5 },
      depensesMensuelles: [{ mois: '2026-11', montant: 1900.5 }],
      echeances: [
        {
          missionId: 'mission-1',
          titre: 'Mission réelle',
          dateLimite,
          statut: 'ouverte',
        },
      ],
      notifications: {
        total: 7,
        nonLues: 2,
        recentes: [{ id: 'notification-1', estLue: false }],
      },
    });
    expect(missions.count).toHaveBeenCalledWith({ where: { clientId: 'client-1' } });
    expect(notifications.count).toHaveBeenNthCalledWith(1, {
      where: { destinataireId: 'client-1' },
    });
    expect(notifications.count).toHaveBeenNthCalledWith(2, {
      where: { destinataireId: 'client-1', estLue: false },
    });
  });

  it('ne traite comme revenus mensuels étudiant que les paiements effectivement libérés', async () => {
    const candidatures = {
      find: jest.fn().mockResolvedValue([
        { statut: StatutCandidature.ACCEPTEE },
        { statut: StatutCandidature.EN_ATTENTE },
        { statut: StatutCandidature.REFUSEE },
      ]),
      createQueryBuilder: jest.fn().mockReturnValue(
        queryBuilder({ rawOne: { enCours: '1', terminees: '2' } }),
      ),
    };
    const transactions = {
      createQueryBuilder: jest
        .fn()
        .mockReturnValueOnce(
          queryBuilder({
            rawMany: [
              { statut: StatutTransaction.CONFIRMEE, montant: '400' },
              { statut: StatutTransaction.LIBEREE, montant: '600' },
            ],
          }),
        )
        .mockReturnValueOnce(
          queryBuilder({ rawMany: [{ mois: '2026-11', revenu: '600' }] }),
        ),
    };
    const service = new StatistiquesService(
      {} as never,
      {} as never,
      candidatures as never,
      {} as never,
      transactions as never,
      {} as never,
    );

    await expect(service.tableauDeBordEtudiant('etudiant-1')).resolves.toMatchObject({
      revenusMensuels: [{ mois: '2026-11', revenu: 600 }],
      revenus: { confirmes: 400, liberes: 600, total: 1000 },
      tauxAcceptationCandidatures: 33.3,
      missionsEnCours: 1,
      missionsTerminees: 2,
      totalCandidatures: 3,
      candidaturesAcceptees: 1,
      candidaturesEnAttente: 1,
    });
    const qbRevenusMensuels = transactions.createQueryBuilder.mock.results[1].value;
    expect(qbRevenusMensuels.andWhere).toHaveBeenCalledWith(
      'transaction.statut = :liberee',
      { liberee: StatutTransaction.LIBEREE },
    );
    expect(qbRevenusMensuels.andWhere).toHaveBeenCalledWith(
      'transaction.dateLiberation IS NOT NULL',
    );
    const qbTravailActif = candidatures.createQueryBuilder.mock.results[0].value;
    expect(qbTravailActif.innerJoin).toHaveBeenCalledWith(
      'candidature.mission',
      'mission',
    );
    expect(qbTravailActif.setParameter).toHaveBeenCalledWith(
      'terminee',
      StatutMission.TERMINEE,
    );
  });

  it('calcule le volume admin uniquement sur les paiements confirmés ou libérés', async () => {
    const utilisateurs = {
      count: jest
        .fn()
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(11),
    };
    const transactions = {
      createQueryBuilder: jest.fn().mockReturnValue(
        queryBuilder({
          rawMany: [
            { statut: StatutTransaction.CONFIRMEE, total: '1', montant: '100' },
            { statut: StatutTransaction.LIBEREE, total: '2', montant: '50' },
            { statut: StatutTransaction.EN_ATTENTE, total: '3', montant: '200' },
          ],
        }),
      ),
    };
    const missions = {
      createQueryBuilder: jest
        .fn()
        .mockReturnValueOnce(
          queryBuilder({
            rawMany: [
              { statut: 'en_cours', total: '1' },
              { statut: StatutMission.TERMINEE, total: '2' },
            ],
          }),
        )
        .mockReturnValueOnce(
          queryBuilder({ rawMany: [{ categorie: 'Design', total: '3' }] }),
        ),
    };
    const candidatures = {
      createQueryBuilder: jest.fn().mockReturnValue(
        queryBuilder({ rawMany: [{ statut: StatutCandidature.ACCEPTEE, total: '4' }] }),
      ),
    };
    const livraisons = {
      createQueryBuilder: jest.fn().mockReturnValue(
        queryBuilder({ rawMany: [{ statut: 'validee', total: '2' }] }),
      ),
    };
    const service = new StatistiquesService(
      utilisateurs as never,
      missions as never,
      candidatures as never,
      livraisons as never,
      transactions as never,
      {} as never,
    );

    await expect(service.tableauDeBordAdmin()).resolves.toMatchObject({
      nombreInscrits: { etudiants: 5, clients: 3, administrateurs: 1, aDefinir: 2, total: 11 },
      volumeAffairesGlobal: 150,
      transactions: {
        total: 6,
        montantConfirme: 100,
        montantLibere: 50,
      },
      missions: { total: 3, terminees: 2 },
      candidatures: { total: 4 },
      livraisons: { total: 2 },
    });
  });

});
