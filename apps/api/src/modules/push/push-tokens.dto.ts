import { IsIn, IsString, Length } from 'class-validator';
import { PUSH_PLATFORMS, type PushPlatform } from './push-token.entity.js';

export class RegisterPushTokenDto {
  @IsString()
  @Length(16, 4096)
  token!: string;

  @IsIn(PUSH_PLATFORMS)
  platform!: PushPlatform;
}

export class UnregisterPushTokenDto {
  @IsString()
  @Length(16, 4096)
  token!: string;
}
