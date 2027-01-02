import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { normalizeEmail } from '~/common/identity/identifier';
import { hashPassword, temporaryPassword } from '~/common/identity/password';
import { Not, Repository } from 'typeorm';
import { RequestContextDto } from '~/common/dto/request-context.dto';
import {
  PLATFORM_PERMISSIONS,
  platformCan,
} from '~/common/auth/platform-permissions';
import { Paginated } from '~/common/dto/paginated.dto';
import { DEFAULT_PAGE_SIZE } from '~/common/dto/pagination-query.dto';
import { AUDIT_ACTIONS } from '~/modules/audit/audit-actions';
import { PlatformAuditService } from '~/modules/audit/services/platform-audit.service';
import { personSearch } from '~/shared/database/person-search';
import { CreatedUserDto, CreateUserDto } from '../dto/create-user.dto';
import { AccountKind, FilterUserDto } from '../dto/filter-user.dto';
import { UpdateUserDto } from '../dto/update-user.dto';
import { User } from '../entities/user.entity';
import { PlatformRole } from '../enums/platform-role.enum';
import { UserStatus } from '../enums/user-status.enum';
import { SessionService } from '~/modules/auth/services/session.service';

@Injectable()
export class UserService {
  private logger = new Logger(UserService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly sessions: SessionService,
    private readonly platformAudit: PlatformAuditService,
  ) {}

  /** One page of accounts by name. */
  async findAll(
    _ctx: RequestContextDto,
    {
      q,
      kind,
      platformRole,
      page = 1,
      limit = DEFAULT_PAGE_SIZE,
    }: FilterUserDto,
  ): Promise<Paginated<User>> {
    this.logger.log(`${this.findAll.name} Service Called`);

    const qb = this.userRepo.createQueryBuilder('u');
    if (kind === AccountKind.STAFF) {
      qb.andWhere('u.platformRole <> :none', { none: PlatformRole.USER });
    }
    if (platformRole) {
      qb.andWhere('u.platformRole = :platformRole', { platformRole });
    }
    if (q?.trim()) {
      const { sql, params } = personSearch('u', q);
      qb.andWhere(sql, params);
    }
    const [items, total] = await qb
      .orderBy('u.name', 'ASC')
      .addOrderBy('u.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return new Paginated(items, total, { page, limit });
  }

  async findById(_ctx: RequestContextDto, id: string): Promise<User> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async createPlatformUser(
    ctx: RequestContextDto,
    dto: CreateUserDto,
  ): Promise<CreatedUserDto> {
    this.logger.log(`${this.createPlatformUser.name} Service Called`);

    const existing = await this.userRepo.findOne({
      where: { email: normalizeEmail(dto.email) },
    });
    if (existing) {
      throw new ConflictException({
        message: 'Email already registered',
        code: 'EMAIL_TAKEN',
      });
    }

    const generated = dto.password ? null : temporaryPassword();
    const hashedPassword = await hashPassword(dto.password ?? generated!);
    const user = this.userRepo.create({
      email: normalizeEmail(dto.email),
      password: hashedPassword,
      // Chosen by an admin: temporary until the user replaces it.
      mustChangePassword: true,
      name: dto.name,
      status: dto.status ?? UserStatus.ACTIVE,
      platformRole: dto.platformRole ?? PlatformRole.USER,
    });
    await this.userRepo.manager.transaction(async (manager) => {
      await manager.save(user);
      await this.platformAudit.record(
        {
          action: AUDIT_ACTIONS.PLATFORM_USER_CREATED,
          entityType: 'user',
          entityId: user.id,
          after: { name: user.name, email: user.email, ...accessOf(user) },
        },
        manager,
      );
    });
    const created = await this.findById(ctx, user.id);
    // Assigned, not spread: the class carries the `@Exclude` rules.
    return Object.assign(created, { temporaryPassword: generated });
  }

  async update(
    ctx: RequestContextDto,
    targetId: string,
    dto: UpdateUserDto,
  ): Promise<User> {
    this.logger.log(`${this.update.name} Service Called`);

    const isSelf = ctx.user?.id === targetId;
    const canManage = platformCan(
      ctx.user?.platformRole,
      PLATFORM_PERMISSIONS.PLATFORM_USERS_MANAGE,
    );

    if (!isSelf && !canManage) {
      throw new ForbiddenException('You can only update your own profile');
    }

    const changesAccess =
      dto.status !== undefined || dto.platformRole !== undefined;
    if (changesAccess && !canManage) {
      throw new ForbiddenException(
        'Only a super admin can change status or platform role',
      );
    }
    // Nobody locks themselves out (or in) by editing their own account.
    if (changesAccess && isSelf) {
      throw new ForbiddenException({
        message: 'You cannot change your own status or platform role',
        code: 'CANNOT_CHANGE_OWN_ACCESS',
      });
    }

    const user = await this.findById(ctx, targetId);
    const before = accessOf(user);
    const after = {
      status: dto.status ?? user.status,
      platformRole: dto.platformRole ?? user.platformRole,
    };
    if (isActiveSuperAdmin(before) && !isActiveSuperAdmin(after)) {
      await this.assertAnotherSuperAdmin(targetId);
    }
    Object.assign(user, dto);
    const saved = await this.userRepo.manager.transaction(async (manager) => {
      const result = await manager.save(user);
      // A school user renaming themselves isn't a platform action.
      if (changesAccess) {
        await this.platformAudit.record(
          {
            action: AUDIT_ACTIONS.PLATFORM_USER_UPDATED,
            entityType: 'user',
            entityId: targetId,
            before,
            after: accessOf(result),
          },
          manager,
        );
      }
      return result;
    });
    // A new role or a blocked account ends every sign-in: the role is in
    // the platform access token.
    const blocked =
      dto.status !== undefined &&
      dto.status !== UserStatus.ACTIVE &&
      dto.status !== UserStatus.PENDING;
    if (blocked || saved.platformRole !== before.platformRole) {
      await this.sessions.revokeAllForUser(saved.id);
    }
    return saved;
  }

  async remove(ctx: RequestContextDto, targetId: string): Promise<void> {
    this.logger.log(`${this.remove.name} Service Called`);

    if (ctx.user?.id === targetId) {
      throw new ForbiddenException({
        message: 'You cannot remove your own account',
        code: 'CANNOT_CHANGE_OWN_ACCESS',
      });
    }
    const user = await this.findById(ctx, targetId);
    if (isActiveSuperAdmin(user)) {
      await this.assertAnotherSuperAdmin(targetId);
    }
    await this.sessions.revokeAllForUser(targetId);
    await this.userRepo.manager.transaction(async (manager) => {
      await manager.delete(User, targetId);
      await this.platformAudit.record(
        {
          action: AUDIT_ACTIONS.PLATFORM_USER_REMOVED,
          entityType: 'user',
          entityId: targetId,
          before: { name: user.name, email: user.email, ...accessOf(user) },
        },
        manager,
      );
    });
  }

  /** The platform always keeps one active super admin to manage staff. */
  private async assertAnotherSuperAdmin(exceptId: string): Promise<void> {
    const others = await this.userRepo.count({
      where: {
        platformRole: PlatformRole.SUPER_ADMIN,
        status: UserStatus.ACTIVE,
        id: Not(exceptId),
      },
    });
    if (others === 0) {
      throw new ConflictException({
        message: 'The platform needs at least one active super admin',
        code: 'LAST_SUPER_ADMIN',
      });
    }
  }
}

/** What the platform audit log keeps of an account's access. */
const accessOf = ({ status, platformRole }: User) => ({
  status,
  platformRole,
});

const isActiveSuperAdmin = (user: {
  status: UserStatus;
  platformRole: PlatformRole;
}) =>
  user.platformRole === PlatformRole.SUPER_ADMIN &&
  user.status === UserStatus.ACTIVE;
