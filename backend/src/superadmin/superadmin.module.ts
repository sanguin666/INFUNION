import { AuthModule } from '../auth/auth.module.js';
import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthGuardsModule } from '../auth/auth-guards.module.js';
import { ActiveModulesModule } from '../active-modules/active-modules.module.js';
import { Poi } from '../pois/entities/poi.entity.js';
import { User } from '../users/entities/user.entity.js';
import { UserPoi } from '../user-pois/entities/user-poi.entity.js';
import { ActiveModule } from '../active-modules/entities/active-module.entity.js';
import { BillingInvoice } from '../active-modules/entities/billing-invoice.entity.js';
import { PushToken } from '../notifications/entities/push-token.entity.js';
import { AuditLog } from './entities/audit-log.entity.js';
import { SuperadminAuthController, SuperadminController } from './superadmin.controller.js';
import { SuperadminAuthService } from './superadmin-auth.service.js';
import { SuperadminService } from './superadmin.service.js';
import { SuperadminBootstrap } from './superadmin-bootstrap.service.js';
import { ErrorTracker } from './error-tracker.js';
import { ErrorAlerts } from './error-alerts.service.js';
import { RegistrationsModule } from '../registrations/registrations.module.js';
import { PlaceClosureModule } from '../place-closure/place-closure.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

@Module({
  imports: [
    AuthGuardsModule,
    // For "Send a reset link" on a community's admin.
    AuthModule,
    ActiveModulesModule,
    RegistrationsModule,
    PlaceClosureModule,
    // Delivery receipts of the notifications, for Technical health.
    NotificationsModule,
    TypeOrmModule.forFeature([Poi, User, UserPoi, ActiveModule, BillingInvoice, PushToken, AuditLog]),
  ],
  controllers: [SuperadminAuthController, SuperadminController],
  providers: [
    SuperadminAuthService,
    SuperadminService,
    SuperadminBootstrap,
    ErrorAlerts,
    ErrorTracker,
    // The same instance counts every route's server errors.
    { provide: APP_INTERCEPTOR, useExisting: ErrorTracker },
  ],
})
export class SuperadminModule {}
