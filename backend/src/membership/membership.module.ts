import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Poi } from '../pois/entities/poi.entity.js';
import { UserPoi } from '../user-pois/entities/user-poi.entity.js';
import { Donation } from '../donations/entities/donation.entity.js';
import { AuthModule } from '../auth/auth.module.js';
import { AuthGuardsModule } from '../auth/auth-guards.module.js';
import { DonationsModule } from '../donations/donations.module.js';
import { MembershipService } from './membership.service.js';
import { MembershipController } from './membership.controller.js';
import { CommunityAccessCache } from './community-access.cache.js';
import { CommunityAccessGuard } from './community-access.guard.js';

@Module({
  imports: [TypeOrmModule.forFeature([Poi, UserPoi, Donation]), AuthModule, AuthGuardsModule, DonationsModule],
  controllers: [MembershipController],
  providers: [MembershipService, CommunityAccessCache, { provide: APP_GUARD, useClass: CommunityAccessGuard }],
  exports: [CommunityAccessCache],
})
export class MembershipModule {}
