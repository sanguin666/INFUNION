import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { Poi } from '../pois/entities/poi.entity.js';
import { Event } from '../events/entities/event.entity.js';
import { Announcement } from '../announcements/entities/announcement.entity.js';
import { isTimeZone, startsBetween } from '../events/occurrences.js';
import { CommunitySiteService, SLUG_PATTERN } from './community-site.service.js';
import { siteLocale } from './site-strings.js';

export const SHARE_KINDS = ['news', 'events'] as const;
export type ShareKind = (typeof SHARE_KINDS)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

/** One news post or event, as its own public page shows it. */
export type PostPage = {
  poi: Poi;
  kind: ShareKind;
  id: string;
  title: string;
  body: string | null;
  imageUrl: string | null;
  /** For a news post, when it was posted; for an event, its next date. */
  date: Date | null;
  /** Events: "Sunday 7 December · 11:00 – 12:30". */
  when: string | null;
  location: string | null;
  timeZone: string;
};

/** What the admin's "Share it" panel needs: a ready text and the link. */
export type SharePayload = {
  url: string;
  title: string;
  text: string;
  imageUrl: string | null;
  sitePublished: boolean;
};

/** Cuts text at a word boundary, keeping its line breaks. */
export function excerpt(text: string | null | undefined, max: number): string {
  const clean = (text ?? '').replace(/\n{3,}/g, '\n\n').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.\-–—·(]+$/, '')}…`;
}

/**
 * Sharing a community's posts on social networks (Seb, 5 Dec 2026): each
 * news post and event gets its own public page with a preview card
 * (Open Graph), and the admin gets a text ready to paste or send with
 * WhatsApp, Facebook, Telegram, X, Instagram or TikTok.
 */
@Injectable()
export class PostShareService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly site: CommunitySiteService,
  ) {}

  private get timeZone(): string {
    const configured = this.config.get<string>('DEFAULT_TIME_ZONE');
    return isTimeZone(configured) ? configured : 'Europe/Madrid';
  }

  /** The post for its public page, or null when there is none to show. */
  async page(slug: string, kind: string, id: string): Promise<PostPage | null> {
    if (!SLUG_PATTERN.test(slug) || !(SHARE_KINDS as readonly string[]).includes(kind)) return null;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const poi = await this.dataSource.getRepository(Poi).findOne({ where: { siteSlug: slug } });
    // A shared link works even before the team puts its website online:
    // sharing the post is the team's choice to make it public.
    if (!poi || poi.suspendedAt || poi.closedAt) return null;
    return this.load(poi, kind as ShareKind, id);
  }

  private async load(poi: Poi, kind: ShareKind, id: string): Promise<PostPage | null> {
    const timeZone = this.timeZone;
    if (kind === 'news') {
      const post = await this.dataSource
        .getRepository(Announcement)
        .findOne({ where: { id, poi: { id: poi.id } } });
      if (!post) return null;
      return {
        poi,
        kind,
        id,
        title: post.title,
        body: post.body ?? null,
        imageUrl: post.imageUrl ?? null,
        date: post.createdAt,
        when: null,
        location: null,
        timeZone,
      };
    }
    const event = await this.dataSource.getRepository(Event).findOne({ where: { id, poi: { id: poi.id } } });
    if (!event) return null;
    const now = new Date();
    const next = startsBetween(event, new Date(now.getTime() - 60 * 1000), new Date(now.getTime() + 120 * DAY_MS), timeZone)[0];
    const start = next ?? new Date(event.startsAt);
    const duration = event.endsAt ? new Date(event.endsAt).getTime() - new Date(event.startsAt).getTime() : null;
    return {
      poi,
      kind,
      id,
      title: event.title,
      body: event.description ?? null,
      imageUrl: null,
      date: start,
      when: whenText(start, duration ? new Date(start.getTime() + duration) : null, poi.language, timeZone),
      location: event.location ?? null,
      timeZone,
    };
  }

  /** The admin's share text and link, in the community's own language. */
  async share(poiId: string, kind: ShareKind, id: string, requestBase: string): Promise<SharePayload> {
    // Makes sure the community has an address, as the Website page does.
    const settings = await this.site.settings(poiId, requestBase);
    const poi = await this.dataSource.getRepository(Poi).findOne({ where: { id: poiId } });
    if (!poi) throw new NotFoundException('Unknown community');
    const post = await this.load(poi, kind, id);
    if (!post) throw new NotFoundException('Unknown post');
    const base = this.site.baseUrl(requestBase);
    const url = `${base}/c/${settings.slug}/${kind}/${id}`;
    const lines: string[] = [post.title];
    if (post.when) lines.push(`🗓 ${post.when}`);
    if (post.location) lines.push(`📍 ${post.location}`);
    const body = excerpt(post.body, kind === 'news' ? 400 : 280);
    const text = [lines.join('\n'), body, url].filter(Boolean).join('\n\n');
    return {
      url,
      title: post.title,
      text,
      imageUrl: post.imageUrl ? (post.imageUrl.startsWith('http') ? post.imageUrl : base + post.imageUrl) : null,
      sitePublished: settings.published,
    };
  }
}

/** "Sunday 7 December · 11:00 – 12:30", in the community's language. */
export function whenText(start: Date, end: Date | null, language: string | null | undefined, timeZone: string): string {
  const locale = siteLocale(language);
  const day = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(start);
  const time = (d: Date) =>
    new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(d);
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} · ${time(start)}${end ? ` – ${time(end)}` : ''}`;
}
