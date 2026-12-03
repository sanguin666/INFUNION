import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UnsupportedMediaTypeException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { RemembranceService } from './remembrance.service.js';
import { CreateRememberedPersonDto, CreateRemembranceMessageDto, UpdateRememberedPersonDto } from './dto/remembrance.dto.js';
import {
  JwtAuthGuard,
  OptionalJwtAuthGuard,
  type AuthenticatedRequest,
  type MaybeAuthenticatedRequest,
} from '../auth/guards/jwt-auth.guard.js';
import { PoiAdminGuard } from '../auth/guards/poi-admin.guard.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { MAX_PICTURE_UPLOAD_BYTES, pictureStorage, SMALL_PICTURE_SIDE } from '../common/upload/image-storage.js';
import { publicUrlFor } from '../common/upload/multer-storage.js';

const PHOTOS = 'remembrance';

/**
 * In memory. Reading is open like the rest of a community's page; adding
 * people is the team's; leaving a message needs an account.
 */
@Controller('pois/:poiId/remembrance')
export class RemembranceController {
  constructor(
    private readonly remembrance: RemembranceService,
    private readonly moderation: ModerationService,
  ) {}

  @Get()
  list(@Param('poiId', ParseUUIDPipe) poiId: string) {
    return this.remembrance.list(poiId);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  findOne(
    @Req() request: MaybeAuthenticatedRequest,
    @Param('poiId', ParseUUIDPipe) poiId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.remembrance.findOne(poiId, id, request.userId);
  }

  @Post()
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  create(@Param('poiId', ParseUUIDPipe) poiId: string, @Body() dto: CreateRememberedPersonDto) {
    return this.remembrance.create(poiId, dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  update(
    @Param('poiId', ParseUUIDPipe) poiId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRememberedPersonDto,
  ) {
    return this.remembrance.update(poiId, id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  remove(@Param('poiId', ParseUUIDPipe) poiId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.remembrance.remove(poiId, id);
  }

  @Post(':id/photo')
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  @UseInterceptors(
    FileInterceptor('image', {
      storage: pictureStorage(PHOTOS, SMALL_PICTURE_SIDE),
      limits: { fileSize: MAX_PICTURE_UPLOAD_BYTES },
      fileFilter: (_req, file, callback) => {
        if (!file.mimetype.startsWith('image/')) {
          callback(new UnsupportedMediaTypeException('File must be an image'), false);
          return;
        }
        callback(null, true);
      },
    }),
  )
  uploadPhoto(
    @Param('poiId', ParseUUIDPipe) poiId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() image?: Express.Multer.File,
  ) {
    if (!image) throw new BadRequestException('No image uploaded');
    return this.remembrance.setPhoto(poiId, id, publicUrlFor(PHOTOS, image.filename));
  }

  @Delete(':id/photo')
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  removePhoto(@Param('poiId', ParseUUIDPipe) poiId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.remembrance.setPhoto(poiId, id, null);
  }

  @Post(':id/messages')
  @UseGuards(JwtAuthGuard)
  async addMessage(
    @Req() request: AuthenticatedRequest,
    @Param('poiId', ParseUUIDPipe) poiId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateRemembranceMessageDto,
  ) {
    await this.moderation.assertCanPost(poiId, request.userId);
    return this.remembrance.addMessage(poiId, id, request.userId, dto.body);
  }

  /** A member takes back their own message. */
  @Delete('messages/:messageId')
  @UseGuards(JwtAuthGuard)
  removeOwnMessage(
    @Req() request: AuthenticatedRequest,
    @Param('poiId', ParseUUIDPipe) poiId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
  ) {
    return this.remembrance.removeMessage(poiId, messageId, request.userId, false);
  }

  /** The team removes any message. */
  @Delete('messages/:messageId/as-team')
  @UseGuards(JwtAuthGuard, PoiAdminGuard)
  removeMessage(
    @Param('poiId', ParseUUIDPipe) poiId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
  ) {
    return this.remembrance.removeMessage(poiId, messageId, null, true);
  }
}
