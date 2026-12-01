import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUrl, Matches, MaxLength } from 'class-validator';
import { EmptyStringToNull } from '../transforms/empty-to-null.js';

/**
 * A website as people type it ("meditaenvalencia.org", "www.x.es/") made
 * into an address a phone can open: https:// in front when it has no
 * scheme. Blank stays null (not set).
 */
export function normaliseWebsite(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed.replace(/^\/+/, '')}`;
}

export class UpdatePoiProfileDto {
  @IsOptional()
  @IsString()
  description?: string;

  // Not strictly URL-validated — admins may clear it back to empty, and a
  // loose check is friendlier than rejecting an otherwise-valid image link.
  @IsOptional()
  @IsString()
  pictureUrl?: string;

  @IsOptional()
  @IsString()
  qrFlyerHeadline?: string;

  @IsOptional()
  @IsString()
  qrFlyerSubtext?: string;

  // The community's phone (Seb, 1 Dec 2026), written as people read it
  // ("641 47 80 27", "+34 963 00 00 00"); the app dials the digits.
  @IsOptional()
  @IsString()
  @MaxLength(30)
  @Matches(/^\+?[\d\s().-]{6,}$/, { message: 'phone must be a phone number' })
  @EmptyStringToNull()
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'website must be a web address' })
  @Transform(({ value }) => normaliseWebsite(value))
  website?: string | null;
}
