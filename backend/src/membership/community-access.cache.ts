import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Poi } from '../pois/entities/poi.entity.js';
import { membersOnly, type FeeSettings } from './membership-access.js';

type Entry = { at: number; settings: (FeeSettings & { inviteOnly: boolean }) | null };

const TTL_MS = 15_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Whether a community is private or charges a fee, for the guard that runs
 * on every request: remembered a few seconds so an open community (nearly
 * all of them) costs no extra query per request. A change of settings
 * from the admin forgets it at once.
 */
@Injectable()
export class CommunityAccessCache {
  private readonly entries = new Map<string, Entry>();

  constructor(@InjectRepository(Poi) private readonly pois: Repository<Poi>) {}

  async get(poiId: string): Promise<Entry['settings']> {
    if (!UUID.test(poiId)) return null;
    const hit = this.entries.get(poiId);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.settings;
    const poi = await this.pois.findOne({
      where: { id: poiId },
      select: { id: true, inviteOnly: true, membershipFee: true, membershipPeriod: true },
    });
    const settings = poi
      ? { inviteOnly: poi.inviteOnly, membershipFee: poi.membershipFee ?? null, membershipPeriod: poi.membershipPeriod ?? null }
      : null;
    if (this.entries.size > 5000) this.entries.clear();
    this.entries.set(poiId, { at: Date.now(), settings });
    return settings;
  }

  async membersOnly(poiId: string): Promise<boolean> {
    const settings = await this.get(poiId);
    return !!settings && membersOnly(settings);
  }

  forget(poiId: string): void {
    this.entries.delete(poiId);
  }
}
