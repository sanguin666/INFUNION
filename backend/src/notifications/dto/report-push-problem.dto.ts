import { IsString, MaxLength } from 'class-validator';

/** Why the app could not get a push token on this phone, in its own words. */
export class ReportPushProblemDto {
  @IsString()
  @MaxLength(300)
  reason!: string;
}
