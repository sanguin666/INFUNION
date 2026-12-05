import {
  AfterLoad,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { UserPoi } from '../../user-pois/entities/user-poi.entity.js';
import { ActiveModule } from '../../active-modules/entities/active-module.entity.js';
import { PoiType } from '../../common/enums/poi-type.enum.js';
import { Language } from '../../common/enums/language.enum.js';
import { BillingInterval } from '../../common/enums/billing-interval.enum.js';
import { PlanTier } from '../../common/enums/plan-tier.enum.js';
import { ModuleType } from '../../common/enums/module-type.enum.js';
import { TaxScheme } from '../../common/enums/tax-scheme.enum.js';
import { PoiTheme } from '../../common/enums/poi-theme.enum.js';
import { payoutsReady } from '../../donations/payouts-account.js';

export type MembershipPeriod = 'once' | 'month';

/**
 * A point of interest a user can join: a church today, potentially other
 * kinds of venues/organizations later (the product started with churches,
 * hence "POI" rather than a narrower name).
 */
@Entity('pois')
@Index('IDX_pois_lat_lng', ['latitude', 'longitude'])
// Trigram index for the map's search by name, on the same folded name
// places-map.service.ts searches. Made by a migration (an expression
// index TypeORM can't describe), so synchronize leaves it alone.
@Index('IDX_pois_name_search', { synchronize: false })
// One Stripe account per community, apart from the shared 'demo' one:
// a partial index made by the CommunityPayouts migration.
@Index('IDX_pois_stripe_account', { synchronize: false })
export class Poi {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  name!: string;

  // Drives the app's visual theme (accent color, imagery, wording).
  @Column({ type: 'enum', enum: PoiType, default: PoiType.CHURCH })
  type!: PoiType;

  // The language this POI publishes content in (announcements, events,
  // etc.) — not translated for readers yet, just tagged, since there's no
  // translation service wired up. The app's own menus translate separately
  // based on the reader's own language (see the `language` column on User).
  @Column({ type: 'enum', enum: Language, default: Language.EN })
  language!: Language;

  // Shown on the POI's hub screen in the app and on its onboarding flyer.
  @Column('text', { nullable: true })
  description?: string;

  // A URL to a logo/photo for the POI — pasted in by the admin for now
  // rather than uploaded (the upload pipeline used for announcement voice
  // messages could be reused for direct uploads later).
  @Column({ name: 'picture_url', nullable: true })
  pictureUrl?: string;

  // The community's own logo, uploaded in the admin (a path under
  // /uploads). Optional: without one the app's header shows its initials
  // in its theme colour (Seb chose this placement, 28 Oct 2026).
  @Column('varchar', { name: 'logo_url', nullable: true })
  logoUrl?: string | null;

  // The accent its pages wear in the app; see PoiTheme.
  @Column({ type: 'varchar', default: PoiTheme.PURPLE })
  theme!: PoiTheme;

  // Editable text for the printable onboarding flyer generated on the
  // admin dashboard's "My QR" page — left blank to fall back to a
  // sensible default there.
  @Column({ name: 'qr_flyer_headline', nullable: true })
  qrFlyerHeadline?: string;

  @Column('text', { name: 'qr_flyer_subtext', nullable: true })
  qrFlyerSubtext?: string;

  // The order this POI wants its modules to appear in the app's bottom
  // menu: the first few get a button of their own, the rest fall under
  // More. Modules left out keep their default position at the end, so an
  // empty list simply means "whatever the app defaults to".
  @Column('text', { name: 'menu_order', array: true, default: () => "'{}'" })
  menuOrder!: ModuleType[];

  // What a Mass intention costs here, as the diocese sets it. null lets
  // the person asking choose what to give (or nothing).
  @Column('numeric', {
    name: 'mass_intention_offering',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: {
      to: (value: number | null | undefined) => value,
      from: (value: string | null) => (value === null ? null : Number.parseFloat(value)),
    },
  })
  massIntentionOffering?: number | null;

  // Lectures du jour: an official site for the day's readings, shown as a
  // button under what the office wrote. `{date}` becomes YYYY-MM-DD.
  @Column({ name: 'readings_link_url', type: 'varchar', nullable: true })
  readingsLinkUrl?: string | null;

  // Who issues the tax receipts: the legal body behind the community (in
  // France the diocesan association, in Spain the parish or diocese with
  // its own CIF), which is rarely the name people know the place by.
  @Column('varchar', { name: 'legal_name', nullable: true })
  legalName?: string | null;

  @Column('varchar', { name: 'legal_tax_id', nullable: true })
  legalTaxId?: string | null;

  @Column('text', { name: 'legal_address', nullable: true })
  legalAddress?: string | null;

  @Column('varchar', { name: 'receipt_signatory', nullable: true })
  receiptSignatory?: string | null;

  // What a gift here is worth on the giver's tax return (see TaxScheme):
  // the receipt's wording, the app's "what it really costs you" line and
  // the modelo 182 all follow it.
  @Column({ name: 'tax_scheme', type: 'varchar', default: TaxScheme.NONE })
  taxScheme!: TaxScheme;

  // A phone the tax office can call about the modelo 182 (with the
  // signatory as the contact person).
  @Column('varchar', { name: 'legal_phone', nullable: true })
  legalPhone?: string | null;

  // ---- Billing (Seb, 30 Sep 2026; plans since 29 Oct 2026) ----
  // Monthly or yearly; yearly (ten months for twelve) is offered first.
  @Column({ name: 'billing_interval', type: 'enum', enum: BillingInterval, default: BillingInterval.YEARLY })
  billingInterval!: BillingInterval;

  // The plan, which decides the modules the community can show. See
  // active-modules/billing-rules.ts.
  @Column({ type: 'varchar', default: PlanTier.BASIC })
  plan!: PlanTier;

  // While the plan is a free month: when that month ends.
  @Column({ name: 'plan_trial_ends_at', type: 'timestamptz', nullable: true })
  planTrialEndsAt?: Date | null;

  // One free month per community, whichever plan it was on.
  @Column({ name: 'plan_trial_used', default: false })
  planTrialUsed!: boolean;

  // A smaller plan chosen while a bigger one is paid; starts on the renewal date.
  @Column({ name: 'pending_plan', type: 'varchar', nullable: true })
  pendingPlan?: PlanTier | null;

  // Given by infunion (superadmin): the plan is never billed and never ends.
  @Column({ name: 'plan_offered', default: false })
  planOffered!: boolean;

  // "Offert": every module on at no charge. Set on the communities that
  // existed before billing, the demos among them; only infunion sets it.
  @Column({ name: 'billing_comped', default: false })
  billingComped!: boolean;

  // How the community pays, as shown back to it ("Prélèvement SEPA ·
  // •••• 4521"). Demo stage: nothing is charged, so only the label is kept.
  @Column('varchar', { name: 'payment_method_label', nullable: true })
  paymentMethodLabel?: string | null;

  // The paid plan renews on this date. null while nothing is paid.
  @Column({ name: 'billing_renews_at', type: 'timestamptz', nullable: true })
  billingRenewsAt?: Date | null;

  // Set by the superadmin: the community's admins are locked out, it no
  // longer shows in the directory and nobody new can join it. Nothing is
  // deleted; lifting the suspension brings everything back.
  @Column({ name: 'suspended_at', type: 'timestamptz', nullable: true })
  suspendedAt?: Date | null;

  // The place's own admins closing its account (Seb, 2 Nov 2026; see
  // place-closure). Asked: hidden from the map, search and QR, no new
  // gifts, members still read, any admin can take it back until
  // closesAt. Closed: content and member links erased, only this row (a
  // shell with the legal identity) and the records the law keeps remain.
  @Column({ name: 'closing_requested_at', type: 'timestamptz', nullable: true })
  closingRequestedAt?: Date | null;

  @Column({ name: 'closes_at', type: 'timestamptz', nullable: true })
  closesAt?: Date | null;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt?: Date | null;

  // Who asked, as a name: the account may be gone before the record is.
  @Column('varchar', { name: 'closing_requested_by', nullable: true })
  closingRequestedBy?: string | null;

  @Column('varchar', { name: 'closing_reason', nullable: true })
  closingReason?: string | null;

  // Where this community's contributions are paid (Seb, 9 Nov 2026):
  // its own Stripe account, linked through Stripe Connect. infunion never
  // holds the money: each payment lands on this account and only
  // infunion's fee comes back to the platform. 'demo' marks a community
  // set up without Stripe (local demo, production before real payments).
  @Column('varchar', { name: 'stripe_account_id', nullable: true })
  stripeAccountId?: string | null;

  // Stripe's own word on the account, refreshed from account.updated and
  // whenever the admin opens Contributions.
  @Column({ name: 'stripe_charges_enabled', default: false })
  stripeChargesEnabled!: boolean;

  @Column({ name: 'stripe_payouts_enabled', default: false })
  stripePayoutsEnabled!: boolean;

  @Column({ name: 'stripe_details_submitted', default: false })
  stripeDetailsSubmitted!: boolean;

  // The community's own Bizum number (Seb, 16 Nov 2026), 9 digits. Members
  // send a Bizum straight to it from their bank app and the team confirms
  // it in the admin (donations/bizum.ts). null: Bizum is not offered.
  @Column('varchar', { name: 'bizum_phone', length: 20, nullable: true })
  bizumPhone?: string | null;

  // Whether members can contribute here: false hides Contributions in the
  // app and greys it out in the admin. Worked out on load, never stored.
  paymentsReady?: boolean;

  @AfterLoad()
  setPaymentsReady() {
    this.paymentsReady = payoutsReady(this);
  }

  // How to reach the community outside the app (Seb, 1 Dec 2026): a
  // phone members can call and its own website, shown as links on its
  // home page in the app and on its small site. Fields of their own so
  // they no longer have to sit inside the description.
  @Column('varchar', { length: 30, nullable: true })
  phone?: string | null;

  @Column('varchar', { length: 200, nullable: true })
  website?: string | null;

  @Column({ nullable: true })
  address?: string;

  @Column({ nullable: true })
  city?: string;

  @Column({ name: 'postal_code', nullable: true })
  postalCode?: string;

  // Where the place is, for the map of communities and "near you" (Seb,
  // 18 Oct 2026). Set from the admin: the address is looked up once with
  // OpenStreetMap's Nominatim, then the pin can be dragged. null until
  // then, and a place without coordinates is simply left off the map.
  @Column('double precision', { nullable: true })
  latitude?: number | null;

  @Column('double precision', { nullable: true })
  longitude?: number | null;

  // Whether the place shows on the map and in "near you" for people who
  // are not members yet. On by default; the community can turn it off.
  @Column({ name: 'map_visible', default: true })
  mapVisible!: boolean;

  // The community's own small website (Seb, 9 Nov 2026, #195): its
  // address (/c/<slug>), whether it is published, and the parts the team
  // chose to leave out.
  @Column('varchar', { name: 'site_slug', length: 40, nullable: true, unique: true })
  siteSlug?: string | null;

  @Column({ name: 'site_published', default: false })
  sitePublished!: boolean;

  @Column('jsonb', { name: 'site_hidden', default: () => "'[]'" })
  siteHidden!: string[];

  // Unique token encoded in the QR code printed on the flyer displayed at
  // the POI's entrance, used for automatic onboarding of a user.
  @Column({ name: 'qr_code_token', unique: true })
  qrCodeToken!: string;

  // Private community (Seb, 5 Dec 2026): people join only with the code or
  // QR the team gives them. Off the map, out of search and the sitemap,
  // and nothing of it can be read by someone who has not joined.
  @Column({ name: 'invite_only', default: false })
  inviteOnly!: boolean;

  // The code (and the QR made from it) a private community gives the
  // people it invites. Not the flyer's qrCodeToken, which members' phones
  // keep to reopen the community: a new code must not lock them out.
  // Never sent with the community; only the team reads it.
  @Column('varchar', { name: 'invite_code', length: 12, nullable: true, unique: true, select: false })
  inviteCode?: string | null;

  // Paid membership (Seb, 5 Dec 2026): what joining costs, once or every
  // month. null: free. Paid straight to the community's Stripe account.
  @Column('numeric', {
    name: 'membership_fee',
    precision: 8,
    scale: 2,
    nullable: true,
    transformer: {
      to: (value: number | null | undefined) => value,
      from: (value: string | null) => (value === null ? null : Number.parseFloat(value)),
    },
  })
  membershipFee?: number | null;

  @Column('varchar', { name: 'membership_period', length: 10, nullable: true })
  membershipPeriod?: MembershipPeriod | null;

  // Express sign-up (Seb, 5 Dec 2026): a community made from the landing's
  // one-screen form opens its admin at once but stays out of sight (no
  // map, search, sitemap, public page, join or pay page) until the
  // superadmin has checked its documents and approved it.
  @Column({ name: 'awaiting_approval', default: false })
  awaitingApproval!: boolean;

  // When its team finished (or skipped) the first sign-in setup steps.
  // null: the admin opens on the setup steps. Every community older than
  // the setup steps was marked done by the migration.
  @Column({ name: 'setup_done_at', type: 'timestamptz', nullable: true })
  setupDoneAt?: Date | null;

  @OneToMany(() => UserPoi, (membership) => membership.poi)
  members!: Relation<UserPoi>[];

  @OneToMany(() => ActiveModule, (activeModule) => activeModule.poi)
  activeModules!: Relation<ActiveModule>[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
