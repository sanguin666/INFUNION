import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { PoiAdminGuard } from '../auth/guards/poi-admin.guard.js';
import { returnUrlBase } from '../donations/donations.controller.js';
import { MembershipService } from './membership.service.js';
import { SetOfferedDto, UpdateMembershipSettingsDto } from './dto/membership-settings.dto.js';

/**
 * Who can join and what it costs (Seb, 5 Dec 2026). The team's settings
 * under /membership-settings, the member's own under /membership.
 */
@Controller('pois/:poiId')
export class MembershipController {
  constructor(
    private readonly service: MembershipService,
    private readonly config: ConfigService,
  ) {}

  @Get('membership-settings')
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  settings(@Param('poiId') poiId: string) {
    return this.service.settings(poiId);
  }

  @Put('membership-settings')
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  update(@Param('poiId') poiId: string, @Body() dto: UpdateMembershipSettingsDto) {
    return this.service.updateSettings(poiId, dto);
  }

  @Post('membership-settings/new-code')
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  newCode(@Param('poiId') poiId: string) {
    return this.service.newCode(poiId);
  }

  @Get('membership-settings/members')
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  members(@Param('poiId') poiId: string) {
    return this.service.memberLines(poiId);
  }

  @Patch('membership-settings/members/:userId')
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  offer(@Param('poiId') poiId: string, @Param('userId', ParseUUIDPipe) userId: string, @Body() dto: SetOfferedDto) {
    return this.service.setOffered(poiId, userId, dto.offered);
  }

  // ---- The member's own ----

  @Get('membership')
  @UseGuards(JwtAuthGuard)
  mine(@Param('poiId') poiId: string, @Req() request: AuthenticatedRequest) {
    return this.service.mine(poiId, request.userId);
  }

  @Post('membership/pay')
  @UseGuards(JwtAuthGuard)
  pay(@Param('poiId') poiId: string, @Req() request: AuthenticatedRequest) {
    return this.service.pay(poiId, request.userId, returnUrlBase(this.config, request));
  }

  @Post('membership/stop')
  @UseGuards(JwtAuthGuard)
  stop(@Param('poiId') poiId: string, @Req() request: AuthenticatedRequest) {
    return this.service.stop(poiId, request.userId);
  }

  @Post('membership/card')
  @UseGuards(JwtAuthGuard)
  card(@Param('poiId') poiId: string, @Req() request: AuthenticatedRequest) {
    const returnUrl = `${returnUrlBase(this.config, request)}/donations/return?status=card`;
    return this.service.cardUrl(poiId, request.userId, returnUrl);
  }
}
