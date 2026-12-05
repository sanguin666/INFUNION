import { CanActivate, ExecutionContext, ForbiddenException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Request } from 'express';
import { UserPoi } from '../user-pois/entities/user-poi.entity.js';
import { Donation, DonationStatus } from '../donations/entities/donation.entity.js';
import { SuperadminAccess } from '../auth/superadmin-access.service.js';
import { extractBearerToken } from '../auth/bearer.js';
import { CommunityAccessCache } from './community-access.cache.js';
import { membershipState } from './membership-access.js';

/**
 * Routes of a members-only community that stay open to anyone: the
 * member's own membership (to pay for it), the page Stripe sends payers
 * back to, the payment status the app polls, the web app's icon, and
 * leaving.
 */
const OPEN_TO_ALL: RegExp[] = [
  /^\/pois\/:poiId\/(web-manifest|app-icon\/:file)$/,
  /^\/pois\/:poiId\/donations\/(return|config|:donationId\/status)$/,
];

/** Open to someone who joined but hasn't paid the fee yet. */
const OPEN_TO_UNPAID: RegExp[] = [
  /^\/pois\/:poiId$/,
  /^\/pois\/:poiId\/membership(\/.*)?$/,
  /^\/auth\/me\/pois\/:poiId$/,
  /^\/users\/:userId\/pois\/:poiId$/,
];

/**
 * A private community, or one with a paid membership (Seb, 5 Dec 2026),
 * is for its members: everything under /pois/:poiId is refused to
 * guests and to people who haven't joined, and to members who haven't
 * paid the fee (402, so the app can show "pay your membership").
 * The team and the superadmin always pass. Communities without either
 * setting (nearly all) are let through after one cached lookup.
 *
 * Runs on every route (APP_GUARD), before the route's own guards, so it
 * reads the token itself.
 */
@Injectable()
export class CommunityAccessGuard implements CanActivate {
  constructor(
    private readonly cache: CommunityAccessCache,
    private readonly jwt: JwtService,
    private readonly superadmin: SuperadminAccess,
    @InjectRepository(UserPoi)
    private readonly memberships: Repository<UserPoi>,
    @InjectRepository(Donation)
    private readonly donations: Repository<Donation>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const request = context.switchToHttp().getRequest<Request>();
    const poiId = request.params?.poiId;
    if (typeof poiId !== 'string') return true;
    if (!(await this.cache.membersOnly(poiId))) return true;

    const path: string = request.route?.path ?? '';
    if (OPEN_TO_ALL.some((pattern) => pattern.test(path))) return true;

    const userId = await this.userId(request);
    if (!userId) throw new ForbiddenException('members_only');
    const membership = await this.memberships.findOne({
      where: { user: { id: userId }, poi: { id: poiId } },
      relations: { poi: true },
    });
    if (!membership) {
      if (await this.superadmin.fromRequest(request)) return true;
      throw new ForbiddenException('members_only');
    }
    if (OPEN_TO_UNPAID.some((pattern) => pattern.test(path))) return true;

    const first = membership.membershipDonationId
      ? await this.donations.findOne({ where: { id: membership.membershipDonationId } })
      : null;
    let lastPaidAt: Date | null = null;
    if (first?.recurring) {
      const last = await this.donations.findOne({
        where: { recurringParentId: first.id, status: DonationStatus.COMPLETED },
        order: { createdAt: 'DESC' },
      });
      lastPaidAt = last?.createdAt ?? null;
    }
    const state = membershipState(membership.poi, membership, first, lastPaidAt);
    if (state === 'ok') return true;
    throw new HttpException({ statusCode: 402, code: 'membership_unpaid', message: 'Pay your membership to come in', state }, HttpStatus.PAYMENT_REQUIRED);
  }

  private async userId(request: Request): Promise<string | null> {
    const token = extractBearerToken(request);
    if (!token) return null;
    try {
      const payload = await this.jwt.verifyAsync<{ sub?: unknown }>(token);
      return typeof payload.sub === 'string' && payload.sub ? payload.sub : null;
    } catch {
      return null;
    }
  }
}
