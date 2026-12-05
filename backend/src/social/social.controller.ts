import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { JwtAuthGuard, type AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { PoiAdminGuard } from '../auth/guards/poi-admin.guard.js';
import { SHARE_KINDS, type ShareKind } from '../community-site/post-share.service.js';
import { ChoosePageDto, PublishSocialDto } from './social.dto.js';
import { SocialService } from './social.service.js';

function requestBase(req: Request): string {
  return `${req.protocol}://${req.get('host') ?? 'localhost'}`;
}

function kindOf(kind: string): ShareKind {
  if (!(SHARE_KINDS as readonly string[]).includes(kind)) throw new BadRequestException('kind_invalid');
  return kind as ShareKind;
}

/** A community's Facebook Page and Instagram, for its admins. */
@Controller('pois/:poiId/social')
@UseGuards(JwtAuthGuard, PoiAdminGuard)
export class SocialController {
  constructor(private readonly social: SocialService) {}

  @Get()
  status(@Param('poiId', ParseUUIDPipe) poiId: string) {
    return this.social.status(poiId);
  }

  @Post('connect')
  connect(@Param('poiId', ParseUUIDPipe) poiId: string, @Req() req: AuthenticatedRequest) {
    return this.social.connectUrl(poiId, req.userId, requestBase(req));
  }

  @Post('page')
  choose(@Param('poiId', ParseUUIDPipe) poiId: string, @Body() dto: ChoosePageDto) {
    return this.social.choose(poiId, dto.pageId);
  }

  @Delete()
  disconnect(@Param('poiId', ParseUUIDPipe) poiId: string) {
    return this.social.disconnect(poiId);
  }

  @Get('posts/:kind/:id')
  history(
    @Param('poiId', ParseUUIDPipe) poiId: string,
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.social.history(poiId, kindOf(kind), id);
  }

  @Post('posts/:kind/:id')
  publish(
    @Param('poiId', ParseUUIDPipe) poiId: string,
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PublishSocialDto,
    @Req() req: Request,
  ) {
    return this.social.publish(poiId, kindOf(kind), id, dto, requestBase(req));
  }
}

/** Where Facebook sends the admin back after sign-in. */
@Controller('social/meta')
export class SocialCallbackController {
  constructor(private readonly social: SocialService) {}

  @Get('callback')
  async callback(
    @Query() query: { code?: string; state?: string; error?: string },
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    res.redirect(302, await this.social.callback(query, requestBase(req)));
  }
}
