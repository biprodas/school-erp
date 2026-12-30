import { Role } from '../entities/role.entity';

export class RoleListItemDto extends Role {
  /**
   * The caller may give, take away and edit this role: they hold every
   * permission in it themselves, with the same reach.
   */
  assignable: boolean;
  /** How many members hold it. */
  memberCount: number;
}
