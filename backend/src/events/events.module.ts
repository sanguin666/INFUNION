import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Event } from './entities/event.entity.js';
import { EventsService } from './events.service.js';
import { EventsController } from './events.controller.js';
import { PoisModule } from '../pois/pois.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { DonationsModule } from '../donations/donations.module.js';
import { EventRegistration } from './entities/event-registration.entity.js';
import { Donation } from '../donations/entities/donation.entity.js';
import { User } from '../users/entities/user.entity.js';
import { EventRegistrationsService } from './event-registrations.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Event, EventRegistration, Donation, User]), PoisModule, AuthModule, DonationsModule],
  controllers: [EventsController],
  providers: [EventsService, EventRegistrationsService],
  exports: [EventsService, EventRegistrationsService],
})
export class EventsModule {}
