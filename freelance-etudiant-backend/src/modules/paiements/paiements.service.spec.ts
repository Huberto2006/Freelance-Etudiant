import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { PaiementsService } from './paiements.service';
import { Transaction } from './entities/transaction.entity';
import { EvenementPaiement } from './entities/evenement-paiement.entity';
import { Livraison } from '../livraisons/entities/livraison.entity';
import { CandidaturesService } from '../candidatures/candidatures.service';
import { NotificationsService } from '../notifications/notifications.service';
import { MvolaService } from './mvola.service';
import { PapiService } from './papi.service';
import { ConfigService } from '@nestjs/config';
import { FacturesService } from '../factures/factures.service';
import { EmailService } from '../email/email.service';
import { UsersService } from '../users/users.service';
import { MoyensPaiementService } from '../moyens-paiement/moyens-paiement.service';
import { MoyensPaiementClientService } from '../moyens-paiement-client/moyens-paiement-client.service';
import {
  MethodePaiement,
  StatutTransaction,
} from './enums/statut-transaction.enum';
import { TypeMoyenPaiement } from '../moyens-paiement/enums/type-moyen-paiement.enum';

describe('PaiementsService', () => {
  let service: PaiementsService;
  let repo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    update: jest.Mock;
  };
  let mvolaService: {
    estConfigure: boolean;
    initierPaiement: jest.Mock;
  };
  let notificationsService: { creer: jest.Mock };
  let moyensPaiementClientService: {
    trouverPourPaiement: jest.Mock;
    findMine: jest.Mock;
  };

  beforeEach(async () => {
    repo = {
      findOne: jest.fn(),
      create: jest.fn((values: Partial<Transaction>) =>
        Object.assign(new Transaction(), values),
      ),
      save: jest.fn(),
      update: jest.fn(),
    };
    mvolaService = {
      estConfigure: true,
      initierPaiement: jest.fn(),
    };
    notificationsService = { creer: jest.fn().mockResolvedValue(undefined) };
    moyensPaiementClientService = {
      trouverPourPaiement: jest.fn(),
      findMine: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        PaiementsService,
        { provide: getRepositoryToken(Transaction), useValue: repo },
        {
          provide: getRepositoryToken(Livraison),
          useValue: { findOne: jest.fn() },
        },
        {
          provide: CandidaturesService,
          useValue: {
            findOne: jest.fn().mockResolvedValue({
              id: 'candidature-1',
              prixPropose: 1000,
              mission: { clientId: 'client-1', titre: 'Mission test' },
              etudiant: { utilisateurId: 'etudiant-1' },
            }),
            assertCandidatureAcceptee: jest.fn(),
          },
        },
        { provide: NotificationsService, useValue: notificationsService },
        { provide: MvolaService, useValue: mvolaService },
        {
          provide: PapiService,
          useValue: { diagnostic: jest.fn(() => ({ ok: false, problemes: [] })) },
        },
        {
          provide: EmailService,
          useValue: { envoyerPaiementInitie: jest.fn().mockResolvedValue(true) },
        },
        { provide: UsersService, useValue: { findById: jest.fn() } },
        {
          provide: MoyensPaiementService,
          useValue: {
            trouverPourPaiement: jest.fn().mockResolvedValue({
              id: 'moyen-etudiant-1',
              type: TypeMoyenPaiement.MVOLA,
              numero: '0341234567',
              nomTitulaire: 'Etudiant Test',
              operateur: 'MVola',
              nomBanque: null,
            }),
          },
        },
        {
          provide: MoyensPaiementClientService,
          useValue: moyensPaiementClientService,
        },
        { provide: ConfigService, useValue: { get: jest.fn() } },
        { provide: FacturesService, useValue: {} },
        {
          provide: getRepositoryToken(EvenementPaiement),
          useValue: { insert: jest.fn().mockResolvedValue({}) },
        },
      ],
    }).compile();

    service = moduleRef.get(PaiementsService);
  });

  it('enregistre la reservation avant l’appel MVola et garde une trace en cas de resultat ambigu', async () => {
    const ordre: string[] = [];
    repo.findOne.mockResolvedValue(null);
    repo.save.mockImplementation(async (transaction: Transaction) => {
      ordre.push('reservation');
      transaction.id = 'transaction-1';
      return transaction;
    });
    repo.update.mockImplementation(async () => {
      ordre.push('mise-a-jour');
      return { affected: 1 };
    });
    mvolaService.initierPaiement.mockImplementation(async () => {
      ordre.push('mvola');
      throw new Error('timeout');
    });

    await expect(
      service.creer('candidature-1', 'client-1', {
        methode: MethodePaiement.MVOLA,
        telephoneDebite: '0341234567',
        moyenPaiementId: 'moyen-etudiant-1',
      }),
    ).rejects.toThrow(/resultat.*incertain/i);

    expect(ordre.slice(0, 2)).toEqual(['reservation', 'mvola']);
    expect(repo.save).toHaveBeenCalledTimes(1);
    expect(repo.update).toHaveBeenCalledWith(
      { id: 'transaction-1', statut: StatutTransaction.EN_ATTENTE },
      { providerStatut: 'initiation_inconnue' },
    );
    expect(notificationsService.creer).not.toHaveBeenCalled();
  });

  it('refuse un moyen MVola appartenant a un autre client meme si un numero est fourni', async () => {
    moyensPaiementClientService.trouverPourPaiement.mockRejectedValue(
      new ForbiddenException('Ce moyen de paiement ne vous appartient pas'),
    );

    await expect(
      service.creer('candidature-1', 'client-1', {
        methode: MethodePaiement.MVOLA,
        telephoneDebite: '0341234567',
        moyenPaiementClientId: 'moyen-client-tiers',
        moyenPaiementId: 'moyen-etudiant-1',
      }),
    ).rejects.toThrow(ForbiddenException);

    expect(moyensPaiementClientService.trouverPourPaiement).toHaveBeenCalledWith(
      'moyen-client-tiers',
      'client-1',
    );
    expect(repo.save).not.toHaveBeenCalled();
    expect(mvolaService.initierPaiement).not.toHaveBeenCalled();
  });

  it('refuse un moyen client enregistré sur la redirection Papi', async () => {
    await expect(
      service.creer('candidature-1', 'client-1', {
        methode: MethodePaiement.PAPI,
        moyenPaiementId: 'moyen-etudiant-1',
        moyenPaiementClientId: 'moyen-client-1',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(repo.save).not.toHaveBeenCalled();
  });

  it('refuse d’utiliser Orange Money directement sur MVola', async () => {
    moyensPaiementClientService.trouverPourPaiement.mockResolvedValue({
      id: 'moyen-client-1',
      type: TypeMoyenPaiement.ORANGE_MONEY,
      numero: '0321234567',
      actif: true,
    });

    await expect(
      service.creer('candidature-1', 'client-1', {
        methode: MethodePaiement.MVOLA,
        telephoneDebite: '0341234567',
        moyenPaiementClientId: 'moyen-client-1',
        moyenPaiementId: 'moyen-etudiant-1',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(repo.save).not.toHaveBeenCalled();
    expect(mvolaService.initierPaiement).not.toHaveBeenCalled();
  });

  it('refuse le débit MVola sans numéro ni moyen MVola actif enregistré', async () => {
    moyensPaiementClientService.findMine.mockResolvedValue([
      {
        id: 'moyen-orange-1',
        type: TypeMoyenPaiement.ORANGE_MONEY,
        numero: '0321234567',
        principal: true,
        actif: true,
      },
    ]);

    await expect(
      service.creer('candidature-1', 'client-1', {
        methode: MethodePaiement.MVOLA,
        moyenPaiementId: 'moyen-etudiant-1',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(mvolaService.initierPaiement).not.toHaveBeenCalled();
  });

  it('annulation concurrente : n’ecrase pas une confirmation deja commitee', async () => {
    const enAttente = Object.assign(new Transaction(), {
      id: 'transaction-1',
      provider: 'manuel',
      statut: StatutTransaction.EN_ATTENTE,
    });
    const confirmee = Object.assign(new Transaction(), {
      id: 'transaction-1',
      provider: 'manuel',
      statut: StatutTransaction.CONFIRMEE,
    });
    repo.findOne
      .mockResolvedValueOnce(enAttente)
      .mockResolvedValueOnce(confirmee);
    repo.update.mockResolvedValue({ affected: 0 });

    await expect(service.annuler('transaction-1')).resolves.toBe(confirmee);

    expect(repo.update).toHaveBeenCalledWith(
      { id: 'transaction-1', statut: StatutTransaction.EN_ATTENTE },
      { statut: StatutTransaction.ANNULEE },
    );
    expect(repo.save).not.toHaveBeenCalled();
    expect(notificationsService.creer).not.toHaveBeenCalled();
  });
});
