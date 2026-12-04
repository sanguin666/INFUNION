import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { PartialType } from '@nestjs/mapped-types';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateRememberedPersonDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @Matches(DATE, { message: 'bornOn must be YYYY-MM-DD' })
  bornOn?: string | null;

  @Matches(DATE, { message: 'diedOn must be YYYY-MM-DD' })
  diedOn!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  text?: string | null;

  @IsOptional()
  @IsBoolean()
  messagesOpen?: boolean;

  @IsOptional()
  @IsBoolean()
  anniversaryReminder?: boolean;
}

export class UpdateRememberedPersonDto extends PartialType(CreateRememberedPersonDto) {}

export class CreateRemembranceMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  body!: string;
}
