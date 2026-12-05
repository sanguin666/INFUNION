import type { ConfigService } from '@nestjs/config';
import type { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity.js';
import { Poi } from '../pois/entities/poi.entity.js';
import { UserPoi } from '../user-pois/entities/user-poi.entity.js';
import { ActiveModule } from '../active-modules/entities/active-module.entity.js';
import { BillingInvoice } from '../active-modules/entities/billing-invoice.entity.js';
import { PlanTrial } from '../active-modules/entities/plan-trial.entity.js';
import { Announcement } from '../announcements/entities/announcement.entity.js';
import { Event } from '../events/entities/event.entity.js';
import { PrayerRequest } from '../prayer-requests/entities/prayer-request.entity.js';
import { Livestream } from '../livestreams/entities/livestream.entity.js';
import { CommunityPost } from '../community/entities/community-post.entity.js';
import { CommunityComment } from '../community/entities/community-comment.entity.js';
import { Donation } from '../donations/entities/donation.entity.js';
import { PhoneVerificationCode } from '../auth/entities/phone-verification-code.entity.js';
import { PoiPageBlock } from '../poi-page/entities/poi-page-block.entity.js';
import { HomePageVersion } from '../home-versions/home-version.entity.js';
import { DonationCampaign } from '../donations/entities/donation-campaign.entity.js';
import { PaymentLink } from '../donations/entities/payment-link.entity.js';
import { ServiceRequest } from '../service-requests/entities/service-request.entity.js';
import { ServiceRequestMessage } from '../service-requests/entities/service-request-message.entity.js';
import { ServiceRequestDocument } from '../service-requests/entities/service-request-document.entity.js';
import { MassIntention } from '../mass-intentions/entities/mass-intention.entity.js';
import { DailyReading } from '../daily-readings/entities/daily-reading.entity.js';
import { PoiBadge } from '../poi-badges/entities/poi-badge.entity.js';
import { PushToken } from '../notifications/entities/push-token.entity.js';
import { PushSend } from '../notifications/entities/push-send.entity.js';
import { WebPushKey } from '../notifications/entities/web-push-key.entity.js';
import { EventReminder } from '../notifications/entities/event-reminder.entity.js';
import { DeviceFollow } from '../notifications/entities/device-follow.entity.js';
import { AuditLog } from '../superadmin/entities/audit-log.entity.js';
import { MemberConversation } from '../member-messages/entities/member-conversation.entity.js';
import { MemberMessage } from '../member-messages/entities/member-message.entity.js';
import { RateLimit } from '../common/rate-limit/rate-limit.entity.js';
import { PlaceRegistration } from '../registrations/entities/place-registration.entity.js';
import { RegistrationBlock } from '../registrations/entities/registration-block.entity.js';
import { ContentReport } from '../moderation/entities/content-report.entity.js';
import { HiddenPerson } from '../moderation/entities/hidden-person.entity.js';
import { PostingBan } from '../moderation/entities/posting-ban.entity.js';
import { ContentTranslation } from '../translations/entities/content-translation.entity.js';
import { ContentLanguage } from '../translations/entities/content-language.entity.js';
import { AssistantUsage } from '../assistant/assistant-usage.entity.js';
import { AssistantQuestion } from '../assistant/assistant-question.entity.js';
import { AdminAssistantUsage } from '../assistant/admin-assistant-usage.entity.js';
import { Contact } from '../contacts/entities/contact.entity.js';
import { Outreach } from '../contacts/entities/outreach.entity.js';
import { OutreachRecipient } from '../contacts/entities/outreach-recipient.entity.js';
import { RememberedPerson } from '../remembrance/entities/remembered-person.entity.js';
import { SocialAccount } from '../social/entities/social-account.entity.js';
import { SocialPost } from '../social/entities/social-post.entity.js';
import { RemembranceMessage } from '../remembrance/entities/remembrance-message.entity.js';
import { EventRegistration } from '../events/entities/event-registration.entity.js';

// Every entity the app maps. Exported so the metadata check in
// typeorm.config.spec.ts, and data-source.ts (which the TypeORM CLI loads
// to generate and run migrations), both see exactly the same list the app
// runs with — a CLI missing an entity would generate a migration dropping
// the table it can't see.
export const ENTITIES = [
  Contact,
  Outreach,
  OutreachRecipient,
  User,
  Poi,
  UserPoi,
  ActiveModule,
  BillingInvoice,
  PlanTrial,
  Announcement,
  Event,
  PrayerRequest,
  Livestream,
  CommunityPost,
  CommunityComment,
  Donation,
  DonationCampaign,
  PaymentLink,
  PoiPageBlock,
  HomePageVersion,
  PhoneVerificationCode,
  ServiceRequest,
  ServiceRequestMessage,
  ServiceRequestDocument,
  MassIntention,
  DailyReading,
  PoiBadge,
  PushToken,
  PushSend,
  WebPushKey,
  EventReminder,
  DeviceFollow,
  AuditLog,
  PlaceRegistration,
  RegistrationBlock,
  MemberConversation,
  MemberMessage,
  RateLimit,
  ContentReport,
  HiddenPerson,
  PostingBan,
  ContentTranslation,
  ContentLanguage,
  AssistantUsage,
  AssistantQuestion,
  AdminAssistantUsage,
  RememberedPerson,
  SocialAccount,
  SocialPost,
  RemembranceMessage,
  EventRegistration,
];

export function buildTypeOrmConfig(
  configService: ConfigService,
): TypeOrmModuleOptions {
  const isProduction =
    configService.get<string>('NODE_ENV', 'development') === 'production';
  // DATABASE_URL (what Railway and most hosts hand out) wins over the
  // DB_* variables when set, so a new region needs one variable, not five.
  const url = configService.get<string>('DATABASE_URL') || undefined;
  return {
    type: 'postgres',
    url,
    host: configService.get<string>('DB_HOST', 'localhost'),
    port: configService.get<number>('DB_PORT', 5432),
    username: configService.get<string>('DB_USERNAME', 'infunion'),
    password: configService.get<string>('DB_PASSWORD', 'infunion'),
    database: configService.get<string>('DB_NAME', 'infunion'),
    entities: ENTITIES,
    migrations: ['dist/migrations/*.js'],
    // Development keeps building the schema straight from the entities, so
    // the demo starts with no migration step and an entity edit shows up on
    // the next save.
    //
    // Production does the opposite: it applies the checked-in migrations on
    // boot and never lets TypeORM reshape the schema on its own. `synchronize`
    // against real data is how a renamed column silently becomes a dropped
    // one. See `npm run migration:generate` in package.json.
    // Connections per copy of the API. Copies x pool size must stay under
    // the database's max_connections (100 on a default Postgres).
    extra: { max: Number(configService.get<string>('DB_POOL_SIZE') ?? 10) },
    synchronize: !isProduction,
    migrationsRun: isProduction,
  };
}
