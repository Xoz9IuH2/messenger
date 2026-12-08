import { Limits } from '@messenger/shared';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const trimArray = ({ value }: { value: unknown }): unknown =>
  Array.isArray(value)
    ? value.map((item) => (typeof item === 'string' ? item.trim() : item))
    : value;

export class CreateDirectRoomDto {
  /** username второго участника лички. */
  @Transform(trim)
  @IsString({ message: 'username должен быть строкой' })
  @Length(Limits.usernameMin, Limits.usernameMax, {
    message: `username должен быть от ${Limits.usernameMin} до ${Limits.usernameMax} символов`,
  })
  username!: string;
}

export class CreateGroupRoomDto {
  /** Название группы. */
  @Transform(trim)
  @IsString({ message: 'name должен быть строкой' })
  @Length(Limits.groupNameMin, Limits.groupNameMax, {
    message: `name должен быть от ${Limits.groupNameMin} до ${Limits.groupNameMax} символов`,
  })
  name!: string;

  /** Username участников, которых сразу добавляем (владелец добавляется сам). */
  @Transform(trimArray)
  @IsOptional()
  @IsArray({ message: 'memberUsernames должен быть массивом' })
  @ArrayMaxSize(Limits.groupInitialMembersMax, {
    message: `Слишком много участников: максимум ${Limits.groupInitialMembersMax} за раз`,
  })
  @IsString({ each: true, message: 'memberUsernames — массив строк' })
  @Length(Limits.usernameMin, Limits.usernameMax, {
    each: true,
    message: `username должен быть от ${Limits.usernameMin} до ${Limits.usernameMax} символов`,
  })
  memberUsernames: string[] = [];
}

export class RenameRoomDto {
  /** Новое название группы. */
  @Transform(trim)
  @IsString({ message: 'name должен быть строкой' })
  @Length(Limits.groupNameMin, Limits.groupNameMax, {
    message: `name должен быть от ${Limits.groupNameMin} до ${Limits.groupNameMax} символов`,
  })
  name!: string;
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
