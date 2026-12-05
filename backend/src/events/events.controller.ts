import { Body, Controller, Delete, Get, Header, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventRegistrationsService } from './event-registrations.service.js';
import type { AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { returnUrlBase } from '../donations/donations.controller.js';
import { EventsService } from './events.service.js';
import { CreateEventDto } from './dto/create-event.dto.js';
import { UpdateEventDto } from './dto/update-event.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PoiAdminGuard } from '../auth/guards/poi-admin.guard.js';

// Events (Mass times, baptisms, weddings, etc.) are the parish's own
// schedule, not congregant-generated content — unlike announcements,
// posting is admin-only too, not just editing/deleting.
@Controller('pois/:poiId/events')
export class EventsController {
  constructor(
    private readonly eventsService: EventsService,
    private readonly registrations: EventRegistrationsService,
    private readonly configService: ConfigService,
  ) {}

  // ---- Sign-up (Seb, 5 Dec 2026) ----

  // Signs the member up; when the place is paid in the app, hands back the
  // Stripe page to open (or 'demo' without Stripe, already paid).
  @Post(':id/signup')
  @UseGuards(JwtAuthGuard)
  signUp(@Param('poiId') poiId: string, @Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.registrations.signUp(poiId, id, request.userId, returnUrlBase(this.configService, request));
  }

  @Get(':id/signup/mine')
  @UseGuards(JwtAuthGuard)
  mySignup(@Param('poiId') poiId: string, @Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.registrations.mine(poiId, id, request.userId);
  }

  @Delete(':id/signup/mine')
  @UseGuards(JwtAuthGuard)
  cancelSignup(@Param('poiId') poiId: string, @Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.registrations.cancel(poiId, id, request.userId);
  }

  // The team's "Who's coming" list, and the same as a spreadsheet.
  @Get(':id/attendees')
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  attendees(@Param('poiId') poiId: string, @Param('id') id: string) {
    return this.registrations.attendees(poiId, id);
  }

  @Get(':id/attendees.csv')
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  attendeesCsv(@Param('poiId') poiId: string, @Param('id') id: string) {
    return this.registrations.attendeesCsv(poiId, id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  create(@Param('poiId') poiId: string, @Body() dto: CreateEventDto) {
    return this.eventsService.create(poiId, dto);
  }

  @Get()
  findForPoi(@Param('poiId') poiId: string) {
    return this.eventsService.findForPoi(poiId);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  update(@Param('poiId') poiId: string, @Param('id') id: string, @Body() dto: UpdateEventDto) {
    return this.eventsService.update(poiId, id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  remove(@Param('poiId') poiId: string, @Param('id') id: string) {
    return this.eventsService.remove(poiId, id);
  }
}
