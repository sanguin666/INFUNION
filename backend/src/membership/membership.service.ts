import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { In, IsNull, Not, Repository } from 'typeorm';
import { Poi } from '../pois/entities/poi.entity.js';
import { UserPoi } from '../user-pois/entities/user-poi.entity.js';
import { Donation, DonationPurpose, DonationStatus } from '../donations/entities/donation.entity.js';
import { DonationsService, type CheckoutResult } from '../donations/donations.service.js';
import { MemberRole } from '../common/enums/member-role.enum.js';
import { payoutsReady } from '../donations/payouts-account.js';
import { StripeService } from '../donations/stripe.service.js';
import { feeApplies, membershipState, paidThrough, type MembershipState } from './membership-access.js';
import { newInviteCode } from './invite-code.js';
import type { UpdateMembershipSettingsDto } from './dto/membership-settings.dto.js';
import { CommunityAccessCache } from './community-access.cache.js';

export type MembershipSettings = {
  inviteOnly: boolean;
  inviteCode: string | null;
  inviteLink: string | null;
  membershipFee: number | null;
  membershipPeriod: 'once' | 'month' | null;
  paymentsReady: boolean;
};

export type MyMembership = {
  state: MembershipState;
  fee: number | null;
  period: 'once' | 'month' | null;
  access: 'free' | 'offered' | 'fee' | null;
  // A monthly fee: until when it is paid (grace included), and the first
  // payment, which "stop" and "change my card" refer to.
  paidThrough: Date | null;
  donationId: string | null;
  recurring: boolean;
  stopped: boolean;
  paymentProblem: string | null;
};

/** One member's fee situation, for the team's Members list. */
export type MemberFeeLine = {
  userId: string;
  access: 'free' | 'offered' | 'fee';
  state: MembershipState;
  recurring: boolean;
  paymentProblem: string | null;
};

/**
 * Private communities and paid membership (Seb, 5 Dec 2026). The rules on
 * who may read what are in community-access.guard.ts; this is the team's
 * settings and the member's own "pay / my membership".
 */
@Injectable()
export class MembershipService {
  constructor(
    @InjectRepository(Poi)
    private readonly pois: Repository<Poi>,
    @InjectRepository(UserPoi)
    private readonly memberships: Repository<UserPoi>,
    @InjectRepository(Donation)
    private readonly donations: Repository<Donation>,
    private readonly donationsService: DonationsService,
    private readonly stripe: StripeService,
    private readonly config: ConfigService,
    private readonly cache: CommunityAccessCache,
  ) {}

  // ---- The team's settings ----

  async settings(poiId: string): Promise<MembershipSettings> {
    const poi = await this.findPoi(poiId);
    return {
      inviteOnly: poi.inviteOnly,
      inviteCode: poi.inviteOnly ? (poi.inviteCode ?? null) : null,
      inviteLink: poi.inviteOnly && poi.inviteCode ? this.joinLink(poi.inviteCode) : null,
      membershipFee: feeApplies(poi) ? (poi.membershipFee ?? null) : null,
      membershipPeriod: feeApplies(poi) ? (poi.membershipPeriod ?? null) : null,
      paymentsReady: payoutsReady(poi, this.stripe.isConfigured),
    };
  }

  async updateSettings(poiId: string, dto: UpdateMembershipSettingsDto): Promise<MembershipSettings> {
    const poi = await this.findPoi(poiId);
    if (dto.inviteOnly !== undefined) {
      poi.inviteOnly = dto.inviteOnly;
      if (poi.inviteOnly && !poi.inviteCode) poi.inviteCode = await this.freeCode();
    }
    if (dto.membershipFee !== undefined || dto.membershipPeriod !== undefined) {
      const wasCharging = feeApplies(poi);
      const fee = dto.membershipFee === undefined ? poi.membershipFee : dto.membershipFee;
      const period = dto.membershipPeriod === undefined ? poi.membershipPeriod : dto.membershipPeriod;
      const charging = (fee ?? 0) > 0 && !!period;
      if ((fee ?? 0) > 0 && !period) throw new BadRequestException('Say once or every month');
      if (charging && !payoutsReady(poi, this.stripe.isConfigured)) {
        throw new ConflictException('payments_not_set_up');
      }
      poi.membershipFee = charging ? fee : null;
      poi.membershipPeriod = charging ? period : null;
      // The fee starts: the people already in either keep coming for free
      // (the default) or are asked to pay like anyone joining now.
      if (charging && !wasCharging) {
        await this.memberships
          .createQueryBuilder()
          .update(UserPoi)
          .set({ access: dto.keepExistingFree === false ? 'fee' : 'free' })
          .where('poi_id = :poiId AND role <> :admin AND access <> :offered', {
            poiId,
            admin: MemberRole.ADMIN,
            offered: 'offered',
          })
          .execute();
      }
    }
    await this.pois.save(poi);
    this.cache.forget(poiId);
    return this.settings(poiId);
  }

  /** A new invitation code: the old code and its QR stop working. */
  async newCode(poiId: string): Promise<MembershipSettings> {
    const poi = await this.findPoi(poiId);
    if (!poi.inviteOnly) throw new ConflictException('Only a private community has an invitation code');
    poi.inviteCode = await this.freeCode();
    await this.pois.save(poi);
    return this.settings(poiId);
  }

  /** The team waives the fee for someone, or takes the waiver back. */
  async setOffered(poiId: string, userId: string, offered: boolean): Promise<MemberFeeLine> {
    const membership = await this.memberships.findOne({ where: { poi: { id: poiId }, user: { id: userId } } });
    if (!membership) throw new NotFoundException('Not a member');
    membership.access = offered ? 'offered' : 'fee';
    await this.memberships.save(membership);
    const [line] = await this.feeLines(poiId, [membership]);
    return line;
  }

  async memberLines(poiId: string): Promise<MemberFeeLine[]> {
    const rows = await this.memberships.find({ where: { poi: { id: poiId } }, relations: { user: true } });
    return this.feeLines(poiId, rows);
  }

  // ---- The member's own ----

  async mine(poiId: string, userId: string): Promise<MyMembership> {
    const poi = await this.findPoi(poiId);
    const membership = await this.memberships.findOne({ where: { poi: { id: poiId }, user: { id: userId } } });
    const fee = feeApplies(poi) ? (poi.membershipFee ?? null) : null;
    const period = feeApplies(poi) ? (poi.membershipPeriod ?? null) : null;
    if (!membership) {
      return { state: 'not_member', fee, period, access: null, paidThrough: null, donationId: null, recurring: false, stopped: false, paymentProblem: null };
    }
    const first = membership.membershipDonationId
      ? await this.donations.findOne({ where: { id: membership.membershipDonationId } })
      : null;
    if (first) await this.donationsService.refreshFromStripe(first);
    const last = first ? await this.lastPaidAt(first.id) : null;
    const state = membershipState(poi, membership, first, last);
    return {
      state,
      fee,
      period,
      access: membership.access,
      paidThrough: first?.recurring && first.status === DonationStatus.COMPLETED ? paidThrough(last ?? first.createdAt) : null,
      donationId: first?.id ?? null,
      recurring: !!first?.recurring,
      stopped: !!first?.recurringCancelledAt,
      paymentProblem: first?.paymentProblem ?? null,
    };
  }

  async pay(poiId: string, userId: string, returnUrlBase: string): Promise<CheckoutResult> {
    const poi = await this.findPoi(poiId);
    if (!feeApplies(poi)) throw new ConflictException('This community has no membership fee');
    const membership = await this.memberships.findOne({ where: { poi: { id: poiId }, user: { id: userId } }, relations: { user: true } });
    if (!membership) throw new NotFoundException('Join the community first');
    const current = await this.mine(poiId, userId);
    if (current.state === 'ok') throw new ConflictException('already_paid');
    // A monthly fee still running at Stripe (card failed): fix the card
    // instead of starting a second one.
    if (current.recurring && !current.stopped && current.paymentProblem) {
      throw new ConflictException('update_card');
    }
    const name = [membership.user.firstName, membership.user.lastName].filter(Boolean).join(' ').trim();
    const checkout = await this.donationsService.startCheckout(
      poiId,
      { amount: poi.membershipFee as number, recurring: poi.membershipPeriod === 'month', donorName: name || undefined },
      returnUrlBase,
      { donorUserId: userId, purpose: DonationPurpose.MEMBERSHIP, productName: this.productName(poi) },
    );
    membership.membershipDonationId = checkout.donationId;
    await this.memberships.save(membership);
    return checkout;
  }

  async stop(poiId: string, userId: string): Promise<MyMembership> {
    const current = await this.mine(poiId, userId);
    if (!current.donationId || !current.recurring) throw new ConflictException('Nothing to stop');
    await this.donationsService.stopMonthly(poiId, current.donationId, userId);
    return this.mine(poiId, userId);
  }

  async cardUrl(poiId: string, userId: string, returnUrl: string) {
    const current = await this.mine(poiId, userId);
    if (!current.donationId || !current.recurring) throw new ConflictException('No monthly fee');
    return this.donationsService.updateCardUrl(poiId, current.donationId, userId, returnUrl);
  }

  // ---- helpers ----

  private async feeLines(poiId: string, rows: UserPoi[]): Promise<MemberFeeLine[]> {
    const poi = await this.findPoi(poiId);
    const ids = rows.map((row) => row.membershipDonationId).filter((id): id is string => !!id);
    const firsts = ids.length ? await this.donations.find({ where: { id: In(ids) } }) : [];
    const byId = new Map(firsts.map((d) => [d.id, d]));
    const lastRows: { parent: string; last: Date }[] = ids.length
      ? await this.donations
          .createQueryBuilder('d')
          .select('d.recurring_parent_id', 'parent')
          .addSelect('MAX(d.created_at)', 'last')
          .where('d.recurring_parent_id IN (:...ids)', { ids })
          .andWhere('d.status = :status', { status: DonationStatus.COMPLETED })
          .groupBy('d.recurring_parent_id')
          .getRawMany()
      : [];
    const lastBy = new Map(lastRows.map((row) => [row.parent, new Date(row.last)]));
    return rows.map((row) => {
      const first = row.membershipDonationId ? (byId.get(row.membershipDonationId) ?? null) : null;
      return {
        userId: row.user?.id ?? '',
        access: row.access,
        state: membershipState(poi, row, first, first ? (lastBy.get(first.id) ?? null) : null),
        recurring: !!first?.recurring,
        paymentProblem: first?.paymentProblem ?? null,
      };
    });
  }

  private async lastPaidAt(firstId: string): Promise<Date | null> {
    const last = await this.donations.findOne({
      where: { recurringParentId: firstId, status: DonationStatus.COMPLETED, stripeInvoiceId: Not(IsNull()) },
      order: { createdAt: 'DESC' },
    });
    return last?.createdAt ?? null;
  }

  private productName(poi: Poi): string {
    const words: Record<string, string> = {
      es: 'Cuota de miembro', en: 'Membership', fr: 'Cotisation', ca: 'Quota de membre', va: 'Quota de membre',
      gl: 'Cota de membro', pt: 'Quota de membro',
    };
    return `${words[poi.language] ?? words.en} — ${poi.name}`;
  }

  private joinLink(code: string): string {
    const landing = (this.config.get<string>('LANDING_URL') ?? 'https://infunion.app').replace(/\/$/, '');
    return `${landing}/?token=${encodeURIComponent(code)}#join`;
  }

  private async freeCode(): Promise<string> {
    for (;;) {
      const code = newInviteCode();
      const taken = await this.pois.exists({ where: { inviteCode: code } });
      if (!taken) return code;
    }
  }

  private async findPoi(poiId: string): Promise<Poi> {
    const poi = await this.pois
      .createQueryBuilder('poi')
      .addSelect('poi.inviteCode')
      .where('poi.id = :poiId', { poiId })
      .getOne();
    if (!poi) throw new NotFoundException('Community not found');
    return poi;
  }
}
