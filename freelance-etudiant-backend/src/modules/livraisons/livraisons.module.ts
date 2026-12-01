import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Livraison } from './entities/livraison.entity';
import { LivraisonVersion } from './entities/livraison-version.entity';
import { LivraisonsService } from './livraisons.service';
import { LivraisonsController } from './livraisons.controller';
import { CandidaturesModule } from '../candidatures/candidatures.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaiementsModule } from '../paiements/paiements.module';
import { EmailsModule } from '../emails/emails.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Livraison, LivraisonVersion]),
    CandidaturesModule,
    NotificationsModule,
    PaiementsModule,
    EmailsModule,
  ],
  providers: [LivraisonsService],
  controllers: [LivraisonsController],
  exports: [LivraisonsService],
})
export class LivraisonsModule {}
