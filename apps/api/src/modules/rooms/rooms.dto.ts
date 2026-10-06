import { Limits } from '@messenger/shared';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateDirectRoomDto {
  /** username второго участника лички. */
  @Transform(trim)
  @IsString({ message: 'username должен быть строкой' })
  @Length(Limits.usernameMin, Limits.usernameMax, {
    message: `username должен быть от ${Limits.usernameMin} до ${Limits.usernameMax} символов`,
  })
  username!: string;
}

export class AddRoomMemberDto {
  /** username того, кого добавляем в чат. */
  @Transform(trim)
  @IsString({ message: 'username должен быть строкой' })
  @Length(Limits.usernameMin, Limits.usernameMax, {
    message: `username должен быть от ${Limits.usernameMin} до ${Limits.usernameMax} символов`,
  })
  username!: string;
}
