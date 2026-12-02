import { IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { Language } from '../../common/enums/language.enum.js';
import { MAX_TOKEN_LENGTH } from '../web-push-token.js';

export class RegisterPushTokenDto {
  // Expo tokens look like ExponentPushToken[xxxxxxxx] (older ones
  // ExpoPushToken[...]); the installed web app sends WebPush[...] (its
  // browser's subscription, see web-push-token.ts). Nothing else can be
  // delivered to.
  @IsString()
  @MaxLength(MAX_TOKEN_LENGTH)
  @Matches(/^(Expo(nent)?PushToken\[[^\]]+\]|WebPush\[[A-Za-z0-9_-]+\])$/)
  token!: string;

  @IsOptional()
  @IsEnum(Language)
  language?: Language;

  // An IANA name such as Europe/Madrid, used to write event times.
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timeZone?: string;

  // The Expo project the app was built for. Phones of an older build
  // (another Expo project) send none, and are not kept: Expo could not
  // deliver to them alongside the current app (Seb, 1 Dec 2026).
  @IsOptional()
  @IsUUID()
  projectId?: string;
}
