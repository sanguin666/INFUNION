import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { CommunitySiteModule } from '../community-site/community-site.module.js';
import { SocialAccount } from './entities/social-account.entity.js';
import { SocialPost } from './entities/social-post.entity.js';
import { MetaGraph } from './meta-graph.js';
import { SocialCallbackController, SocialController } from './social.controller.js';
import { SocialService } from './social.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([SocialAccount, SocialPost]), AuthModule, CommunitySiteModule],
  controllers: [SocialController, SocialCallbackController],
  providers: [SocialService, MetaGraph],
})
export class SocialModule {}
