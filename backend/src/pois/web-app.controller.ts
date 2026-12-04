import { BadRequestException, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { fileStore } from '../common/storage/file-store.js';
import { PoisService } from './pois.service.js';
import { buildManifest, ICON_SIZES, renderIcon, webAppOrigin, type IconSize } from './web-app-identity.js';
import type { Poi } from './entities/poi.entity.js';

/** A community's home-screen identity for the web app; see web-app-identity.ts. */
@Controller('pois')
export class WebAppController {
  constructor(private readonly pois: PoisService) {}

  private async openPoi(poiId: string): Promise<Poi> {
    const poi = await this.pois.findOne(poiId);
    // Nobody installs a community that is closing or gone.
    if (poi.suspendedAt || poi.closingRequestedAt || poi.closedAt) throw new NotFoundException();
    return poi;
  }

  @Get(':poiId/web-manifest')
  async manifest(
    @Param('poiId', ParseUUIDPipe) poiId: string,
    @Query('origin') rawOrigin: string | undefined,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const origin = webAppOrigin(rawOrigin);
    if (!origin) throw new BadRequestException('origin must be the web app address');
    const poi = await this.openPoi(poiId);
    // trust proxy is on (main.ts), so this is the public https address.
    const apiBase = `${request.protocol}://${request.get('host')}`;
    response.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    // The browser fetches a manifest from another site with CORS.
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Cache-Control', 'public, max-age=3600');
    response.send(JSON.stringify(buildManifest(poi, origin, apiBase)));
  }

  @Get(':poiId/app-icon/:file')
  async icon(
    @Param('poiId', ParseUUIDPipe) poiId: string,
    @Param('file') file: string,
    @Res() response: Response,
  ): Promise<void> {
    const match = /^(\d+)(-maskable)?\.png$/.exec(file);
    const size = match ? (Number(match[1]) as IconSize) : null;
    if (!size || !ICON_SIZES.includes(size)) throw new NotFoundException();
    const poi = await this.openPoi(poiId);
    const png = await renderIcon(poi, await readLogo(poi.logoUrl), size, !!match?.[2]);
    response.setHeader('Content-Type', 'image/png');
    response.setHeader('Access-Control-Allow-Origin', '*');
    // A new logo gets picked up within a day; phones keep the icon they
    // installed with anyway.
    response.setHeader('Cache-Control', 'public, max-age=86400');
    response.send(png);
  }
}

/** The uploaded logo's bytes, or null (none, not under /uploads, or missing). */
async function readLogo(logoUrl: string | null | undefined): Promise<Buffer | null> {
  const key = logoUrl ? /\/uploads\/(.+)$/.exec(logoUrl)?.[1] : undefined;
  if (!key) return null;
  const file = await fileStore().open('public', key).catch(() => null);
  if (!file) return null;
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of file.body as AsyncIterable<Buffer>) {
    total += chunk.length;
    // Logos are small; never read something huge into memory.
    if (total > 10 * 1024 * 1024) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
