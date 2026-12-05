import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class ChoosePageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  pageId!: string;
}

export class PublishSocialDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(2)
  @IsIn(['facebook', 'instagram'], { each: true })
  networks!: ('facebook' | 'instagram')[];

  @IsOptional()
  @IsString()
  @MaxLength(2200)
  text?: string;
}
