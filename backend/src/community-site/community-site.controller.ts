import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PoiAdminGuard } from '../auth/guards/poi-admin.guard.js';
import { CommunitySiteService } from './community-site.service.js';
import { UpdateSiteDto } from './dto/update-site.dto.js';
import { esc, renderNotFound, renderSite } from './site-render.js';
import { PostShareService, SHARE_KINDS, type ShareKind } from './post-share.service.js';
import { renderPost } from './post-render.js';

function requestBase(req: Request): string {
  return `${req.protocol}://${req.get('host') ?? 'localhost'}`;
}

/** The community's public website (#195): /c/<slug>, plain HTML. */
@Controller('c')
export class CommunitySitePublicController {
  constructor(
    private readonly site: CommunitySiteService,
    private readonly posts: PostShareService,
  ) {}

  /** The sitemap of published communities, for search engines (listed in the landing's robots.txt). */
  @Get('sitemap.xml')
  async sitemap(@Req() req: Request, @Res() res: Response): Promise<void> {
    const base = this.site.baseUrl(requestBase(req));
    const entries = await this.site.sitemapEntries();
    const urls = entries
      .map((e) => `  <url>\n    <loc>${esc(`${base}/c/${e.slug}`)}</loc>\n    <lastmod>${e.updatedAt.toISOString().slice(0, 10)}</lastmod>\n  </url>`)
      .join('\n');
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  }

  @Get(':slug')
  async page(@Param('slug') slug: string, @Req() req: Request, @Res() res: Response): Promise<void> {
    const data = await this.site.data(slug.toLowerCase());
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    // A short cache for the site; none for "not found", so publishing shows at once.
    res.setHeader('Cache-Control', data ? 'public, max-age=60' : 'no-store');
    if (!data) {
      res.status(404).send(renderNotFound(req.acceptsLanguages('en', 'es', 'fr', 'ca', 'gl', 'pt') || 'es'));
      return;
    }
    res.status(200).send(await renderSite(data, this.site.baseUrl(requestBase(req))));
  }

  /** One news post or event, as a shared link opens it (Seb, 5 Dec 2026). */
  @Get(':slug/:kind/:id')
  async post(
    @Param('slug') slug: string,
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const post = await this.posts.page(slug.toLowerCase(), kind, id);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', post ? 'public, max-age=60' : 'no-store');
    if (!post) {
      res.status(404).send(renderNotFound(req.acceptsLanguages('en', 'es', 'fr', 'ca', 'gl', 'pt') || 'es'));
      return;
    }
    res.status(200).send(await renderPost(post, this.site.baseUrl(requestBase(req))));
  }
}

/** The text and link of the admin's "Share it" panel. */
@Controller('pois/:poiId/share')
@UseGuards(JwtAuthGuard, PoiAdminGuard)
export class PostShareController {
  constructor(private readonly posts: PostShareService) {}

  @Get(':kind/:id')
  share(
    @Param('poiId', ParseUUIDPipe) poiId: string,
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    if (!(SHARE_KINDS as readonly string[]).includes(kind)) throw new BadRequestException('kind_invalid');
    return this.posts.share(poiId, kind as ShareKind, id, requestBase(req));
  }
}

/** The website settings, for the community's admins. */
@Controller('pois/:poiId/site')
@UseGuards(JwtAuthGuard, PoiAdminGuard)
export class CommunitySiteController {
  constructor(private readonly site: CommunitySiteService) {}

  @Get()
  get(@Param('poiId', ParseUUIDPipe) poiId: string, @Req() req: Request) {
    return this.site.settings(poiId, requestBase(req));
  }

  @Patch()
  update(@Param('poiId', ParseUUIDPipe) poiId: string, @Body() dto: UpdateSiteDto, @Req() req: Request) {
    return this.site.update(poiId, dto, requestBase(req));
  }
}
