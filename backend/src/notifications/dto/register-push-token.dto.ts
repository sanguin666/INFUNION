import { IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { Language } from '../../common/enums/language.enum.js';

export class RegisterPushTokenDto {
  // Expo tokens look like ExponentPushToken[xxxxxxxx] (older ones
  // ExpoPushToken[...]). Anything else is not something Expo can deliver to.
  @IsString()
  @MaxLength(200)
  @Matches(/^Expo(nent)?PushToken\[[^\]]+\]$/)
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
