import { ForbiddenException } from '@nestjs/common';
import { Role } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { MissionsService } from '../missions/missions.service';
import { ServicesService } from '../services/services.service';
import { UsersService } from '../users/users.service';
import { AdminController } from './admin.controller';

describe('AdminController', () => {
  const admin: AuthenticatedUser = {
    id: 'admin-connecte',
    email: 'admin@example.mg',
    role: Role.ADMIN,
  };

  let usersService: {
    findById: jest.Mock;
    setActif: jest.Mock;
    setSuspendu: jest.Mock;
  };
  let servicesService: {
    findAllPourModeration: jest.Mock;
  };
  let missionsService: {
    findAllPourModeration: jest.Mock;
  };
  let controller: AdminController;

  beforeEach(() => {
    usersService = {
      findById: jest.fn(),
      setActif: jest.fn(),
      setSuspendu: jest.fn(),
    };
    servicesService = {
      findAllPourModeration: jest.fn(),
    };
    missionsService = {
      findAllPourModeration: jest.fn(),
    };
    controller = new AdminController(
      usersService as unknown as UsersService,
      servicesService as unknown as ServicesService,
      missionsService as unknown as MissionsService,
    );
  });

  it('interdit de lever la suspension de son propre compte admin', async () => {
    usersService.findById.mockResolvedValue({ id: admin.id, role: Role.ADMIN });

    await expect(controller.reactiver(admin.id, admin)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(usersService.setSuspendu).not.toHaveBeenCalled();
  });

  it('interdit d’activer un autre compte admin', async () => {
    usersService.findById.mockResolvedValue({ id: 'autre-admin', role: Role.ADMIN });

    await expect(controller.activer('autre-admin', admin)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(usersService.setActif).not.toHaveBeenCalled();
  });

  it('délègue les listes de modération aux services métier', async () => {
    missionsService.findAllPourModeration.mockResolvedValue([{ id: 'mission-1' }]);
    servicesService.findAllPourModeration.mockResolvedValue([{ id: 'service-1' }]);

    await expect(controller.listerMissionsPourModeration({ limite: 100, page: 1 })).resolves
      .toEqual([{ id: 'mission-1' }]);
    await expect(controller.listerServicesPourModeration({ limite: 100, page: 1 })).resolves
      .toEqual([{ id: 'service-1' }]);
    expect(missionsService.findAllPourModeration).toHaveBeenCalledWith({ limite: 100, page: 1 });
    expect(servicesService.findAllPourModeration).toHaveBeenCalledWith({ limite: 100, page: 1 });
  });

  it('permet les opérations sur les comptes non-admin', async () => {
    const client = { id: 'client', role: Role.CLIENT };
    usersService.findById.mockResolvedValue(client);
    usersService.setSuspendu.mockResolvedValue(client);
    usersService.setActif.mockResolvedValue(client);

    await expect(controller.reactiver(client.id, admin)).resolves.toBe(client);
    await expect(controller.activer(client.id, admin)).resolves.toBe(client);
    expect(usersService.setSuspendu).toHaveBeenCalledWith(client.id, false);
    expect(usersService.setActif).toHaveBeenCalledWith(client.id, true);
  });
});
