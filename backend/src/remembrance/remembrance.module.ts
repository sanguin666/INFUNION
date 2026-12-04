import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RememberedPerson } from './entities/remembered-person.entity.js';
import { RemembranceMessage } from './entities/remembrance-message.entity.js';
import { RemembranceService } from './remembrance.service.js';
import { RemembranceController } from './remembrance.controller.js';
import { ActiveModule } from '../active-modules/entities/active-module.entity.js';
import { PoisModule } from '../pois/pois.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { UsersModule } from '../users/users.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ModerationModule } from '../moderation/moderation.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([RememberedPerson, RemembranceMessage, ActiveModule]),
    PoisModule,
    AuthModule,
    UsersModule,
    NotificationsModule,
    ModerationModule,
  ],
  controllers: [RemembranceController],
  providers: [RemembranceService],
  exports: [RemembranceService],
})
export class RemembranceModule {}
