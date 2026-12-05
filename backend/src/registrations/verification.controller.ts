import { Body, Controller, Get, Param, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PoiAdminGuard } from '../auth/guards/poi-admin.guard.js';
import { documentUploadOptions } from '../common/upload/private-storage.js';
import { SubmitDocumentsDto } from './dto/registration.dto.js';
import { RegistrationsService } from './registrations.service.js';

/**
 * "Go live" in the admin (Seb, 5 Dec 2026): a community from the express
 * sign-up sends its legal name, tax ID and document from here, and the
 * admin's banner reads where the check stands.
 */
@Controller('pois/:poiId/verification')
@UseGuards(JwtAuthGuard, PoiAdminGuard)
export class VerificationController {
  constructor(private readonly registrations: RegistrationsService) {}

  @Get()
  status(@Param('poiId') poiId: string) {
    return this.registrations.verification(poiId);
  }

  // Multipart: the fields plus `document` (a PDF or a photo).
  @Post()
  @UseInterceptors(FileInterceptor('document', documentUploadOptions('registrations')))
  submit(@Param('poiId') poiId: string, @Body() dto: SubmitDocumentsDto, @UploadedFile() document?: Express.Multer.File) {
    return this.registrations.submitDocuments(poiId, dto, document);
  }
}
