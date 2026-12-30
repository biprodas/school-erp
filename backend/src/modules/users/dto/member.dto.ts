import { ApiProperty } from '@nestjs/swagger';
import { MembershipStatus } from '~/modules/memberships/enums/membership-status.enum';

export class MemberRoleDto {
  id: string;
  name: string;
}

/**
 * A member of the school: the global account merged with its membership
 * here and its roles. `id` is the user id, as the user-role endpoints take.
 */
export class MemberDto {
  id: string;
  membershipId: string;
  email: string | null;
  phone: string | null;
  name: string;

  @ApiProperty({ enum: MembershipStatus, enumName: 'MembershipStatus' })
  status: MembershipStatus;

  /** School admin: passes every permission check here. */
  isAdmin: boolean;
  /** Ownership moves only through the platform. */
  isOwner: boolean;
  emailVerifiedAt: Date | null;
  roles: MemberRoleDto[];
  /**
   * The caller may change this member's status, roles or membership: not
   * themselves, the owner, or someone who reaches further than they do.
   * Each action also needs its own permission.
   */
  canManage: boolean;
  /** Has no password of their own yet, so the invite can go out again. */
  canReinvite: boolean;
  createdAt: Date;
  updatedAt: Date;
}
