import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { PoisService } from './pois.service.js';
import { normaliseInviteCode } from '../membership/invite-code.js';
import { UpdatePoiDto } from './dto/update-poi.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PoiAdminGuard } from '../auth/guards/poi-admin.guard.js';

// Creating a community is the superadmin's alone (POST /superadmin/pois,
// Seb 17 Oct 2026): it used to be open to any signed-in account.
@Controller('pois')
export class PoisController {
  constructor(private readonly poisService: PoisService) {}

  // Reading stays open: which places exist, and what one of them is called,
  // is the public directory the app and the landing page both browse.
  @Get()
  findAll() {
    return this.poisService.findAll();
  }

  @Get(':poiId')
  findOne(@Param('poiId') poiId: string) {
    return this.poisService.findOne(poiId);
  }

  // Used by the app when scanning the QR code displayed on the POI's flyer.
  // A private community's invitation code works here too (Seb, 5 Dec
  // 2026): the answer then carries the code in place of the flyer token,
  // so the app joins with the invitation, the only way into it.
  @Get('qr/:qrCodeToken')
  async findByQrCodeToken(@Param('qrCodeToken') qrCodeToken: string) {
    const { poi, viaInvite } = await this.poisService.findForJoin(qrCodeToken);
    return viaInvite ? { ...poi, qrCodeToken: normaliseInviteCode(qrCodeToken) } : poi;
  }

  // The param is named `:poiId` rather than `:id` so PoiAdminGuard, which
  // every other POI-scoped controller already uses, can find it.
  @Patch(':poiId')
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  update(@Param('poiId') poiId: string, @Body() updatePoiDto: UpdatePoiDto) {
    return this.poisService.update(poiId, updatePoiDto);
  }

  // No DELETE: a place is closed through place-closure (grace period,
  // export, the records the law keeps), never deleted outright.
}
