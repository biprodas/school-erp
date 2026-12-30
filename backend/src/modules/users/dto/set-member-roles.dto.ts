import { ArrayMaxSize, IsArray, IsDefined, IsUUID } from 'class-validator';

/** Every role the member should hold from now on. */
export class SetMemberRolesDto {
  @IsDefined()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  roleIds: string[];
}
