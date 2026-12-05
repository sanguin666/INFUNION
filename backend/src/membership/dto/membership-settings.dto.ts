import { IsBoolean, IsIn, IsNumber, IsOptional, Max, Min, ValidateIf } from 'class-validator';

export class UpdateMembershipSettingsDto {
  @IsOptional()
  @IsBoolean()
  inviteOnly?: boolean;

  // null: free.
  @IsOptional()
  @ValidateIf((_dto, value) => value !== null)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(10000)
  membershipFee?: number | null;

  @IsOptional()
  @ValidateIf((_dto, value) => value !== null)
  @IsIn(['once', 'month'])
  membershipPeriod?: 'once' | 'month' | null;

  // When a fee starts: whether the people already in keep coming for free.
  @IsOptional()
  @IsBoolean()
  keepExistingFree?: boolean;
}

export class SetOfferedDto {
  @IsBoolean()
  offered!: boolean;
}
