import { Module } from '@nestjs/common';
import { CommunitySiteService } from './community-site.service.js';
import { CommunitySiteController, CommunitySitePublicController, PostShareController } from './community-site.controller.js';
import { PostShareService } from './post-share.service.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [AuthModule],
  controllers: [CommunitySitePublicController, CommunitySiteController, PostShareController],
  providers: [CommunitySiteService, PostShareService],
  exports: [PostShareService],
})
export class CommunitySiteModule {}
