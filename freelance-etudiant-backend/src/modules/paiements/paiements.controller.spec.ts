import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { PaiementsController } from './paiements.controller';
import { PaiementsService } from './paiements.service';

describe('PaiementsController', () => {
  const admin: AuthenticatedUser = {
    id: 'admin-connecte',
    email: 'admin@example.mg',
    role: Role.ADMIN,
  };

  let service: {
    confirmer: jest.Mock;
    annuler: jest.Mock;
  };
  let controller: PaiementsController;

  beforeEach(() => {
    service = {
      confirmer: jest.fn(),
      annuler: jest.fn(),
    };
    controller = new PaiementsController(
      service as unknown as PaiementsService,
      {} as unknown as ConfigService,
    );
  });

  it('trace l’administrateur qui confirme un paiement manuel', async () => {
    const transaction = { id: 'transaction-1' };
    service.confirmer.mockResolvedValue(transaction);
    const journal = jest.spyOn(Reflect.get(controller, 'logger') as Logger, 'warn');

    await expect(controller.confirmer(transaction.id, admin)).resolves.toBe(transaction);
    expect(journal).toHaveBeenCalledWith(
      'admin=admin-connecte action=paiement.confirmer cible=transaction-1',
    );
  });

  it('trace l’administrateur qui annule un paiement manuel', async () => {
    const transaction = { id: 'transaction-2' };
    service.annuler.mockResolvedValue(transaction);
    const journal = jest.spyOn(Reflect.get(controller, 'logger') as Logger, 'warn');

    await expect(controller.annuler(transaction.id, admin)).resolves.toBe(transaction);
    expect(journal).toHaveBeenCalledWith(
      'admin=admin-connecte action=paiement.annuler cible=transaction-2',
    );
  });
});
