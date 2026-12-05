import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { Poi } from '../pois/entities/poi.entity.js';
import { PlanTrial } from '../active-modules/entities/plan-trial.entity.js';
import { User } from '../users/entities/user.entity.js';
import { PlaceRegistration } from './entities/place-registration.entity.js';
import { RegistrationBlock } from './entities/registration-block.entity.js';
import { RegistrationsController } from './registrations.controller.js';
import { VerificationController } from './verification.controller.js';
import { ActiveModulesModule } from '../active-modules/active-modules.module.js';
import { UserPoi } from '../user-pois/entities/user-poi.entity.js';
import { RegistrationsService } from './registrations.service.js';

@Module({
  imports: [AuthModule, ActiveModulesModule, TypeOrmModule.forFeature([PlaceRegistration, RegistrationBlock, Poi, PlanTrial, User, UserPoi])],
  controllers: [RegistrationsController, VerificationController],
  providers: [RegistrationsService],
  exports: [RegistrationsService],
})
export class RegistrationsModule {}
