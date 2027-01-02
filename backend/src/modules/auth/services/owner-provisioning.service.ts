import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { normalizeEmail, normalizePhone } from '~/common/identity/identifier';
import { unusablePasswordHash } from '~/common/identity/password';
import { AuthTokenType } from '~/common/tokens/auth-token-type.enum';
import { generateToken, hashToken } from '~/common/tokens/secure-token.util';
import { ACTIVATION_TTL_MS } from '~/common/tokens/token-ttl.constants';
import { MailService } from '~/shared/mail/mail.service';
import { AuthToken } from '../entities/auth-token.entity';
import { Membership } from '~/modules/memberships/entities/membership.entity';
import { MembershipRole } from '~/modules/memberships/enums/membership-role.enum';
import { MembershipStatus } from '~/modules/memberships/enums/membership-status.enum';
import { User } from '~/modules/users/entities/user.entity';
import { UserStatus } from '~/modules/users/enums/user-status.enum';
import { Role } from '~/modules/rbac/entities/role.entity';
import { UserRole } from '~/modules/rbac/entities/user-role.entity';
import { ADMIN_ROLE_NAME } from '~/modules/rbac/system-roles.seed';

export interface ProvisionOwnerInput {
  orgId: string;
  userId: string;
}

export interface OwnerAccountInput {
  name: string;
  email?: string;
  phone?: string;
}

export interface OwnerRecipient {
  /** Phone-only owners get no email; the API caller relays the link. */
  email: string | null;
  name: string;
}

/**
 * Makes a (global) user the school-admin owner of an organization and mints
 * a one-time activation token so they can set their password and activate
 * their membership.
 *
 * Runs on a caller-supplied `EntityManager` (the owner connection, usually
 * inside the organization create/transfer transaction), so it is unaffected
 * by row-level security and commits atomically with the caller. Idempotent:
 * re-running just (re)asserts the owner membership + admin role and mints a
 * fresh token. Send the email with {@link sendActivationEmail} after commit.
 */
@Injectable()
export class OwnerProvisioningService {
  private readonly logger = new Logger(OwnerProvisioningService.name);

  constructor(private readonly mailService: MailService) {}

  /**
   * The account a new school's owner signs in with: the one that has the
   * email or phone, else a new one without a password (the activation link
   * lets its owner choose it). An account that was registered but never
   * verified loses its password, and its sessions have to end (`signOut`):
   * nobody has proved that whoever registered it is this person.
   */
  async findOrCreateAccount(
    manager: EntityManager,
    input: OwnerAccountInput,
  ): Promise<{ user: User; signOut: boolean }> {
    const email = input.email ? normalizeEmail(input.email) : null;
    const phone = input.phone ? normalizePhone(input.phone) : null;
    if (!email && !phone) {
      throw new BadRequestException({
        message: 'An email address or a phone number is required',
        code: 'IDENTIFIER_REQUIRED',
      });
    }
    const users = manager.getRepository(User);
    const byEmail = email ? await users.findOne({ where: { email } }) : null;
    const byPhone = phone ? await users.findOne({ where: { phone } }) : null;
    if (byEmail && byPhone && byEmail.id !== byPhone.id) {
      throw new ConflictException({
        message: 'The email and the phone number belong to different accounts',
        code: 'IDENTIFIER_CONFLICT',
      });
    }

    const existing = byEmail ?? byPhone;
    if (!existing) {
      const user = await users.save(
        users.create({
          name: input.name.trim(),
          email,
          phone,
          password: await unusablePasswordHash(),
          passwordSet: false,
          status: UserStatus.ACTIVE,
        }),
      );
      return { user, signOut: false };
    }
    if (existing.status === UserStatus.ACTIVE) {
      return { user: existing, signOut: false };
    }
    if (existing.status !== UserStatus.PENDING) {
      throw new ConflictException({
        message: `This account is ${existing.status} and can't own a school`,
        code: 'OWNER_ACCOUNT_BLOCKED',
      });
    }
    existing.password = await unusablePasswordHash();
    existing.passwordSet = false;
    existing.mustChangePassword = false;
    return { user: await users.save(existing), signOut: true };
  }

  async provisionOwner(
    manager: EntityManager,
    { orgId, userId }: ProvisionOwnerInput,
  ): Promise<{ token: string }> {
    await this.upsertOwnerMembership(
      manager,
      orgId,
      userId,
      MembershipStatus.PENDING,
    );

    // Single-use, expiring activation token (only its hash is stored).
    const rawToken = generateToken();
    await manager.getRepository(AuthToken).save(
      manager.getRepository(AuthToken).create({
        userId,
        orgId,
        tokenHash: hashToken(rawToken),
        type: AuthTokenType.ACTIVATION,
        expiresAt: new Date(Date.now() + ACTIVATION_TTL_MS),
        usedAt: null,
      }),
    );

    this.logger.log(`Provisioned owner ${userId} in organization ${orgId}`);
    return { token: rawToken };
  }

  /**
   * Makes an already verified account (self-serve signup) the owner with an
   * ACTIVE membership: no activation link, they are signed in right away.
   */
  async provisionActiveOwner(
    manager: EntityManager,
    { orgId, userId }: ProvisionOwnerInput,
  ): Promise<void> {
    await this.upsertOwnerMembership(
      manager,
      orgId,
      userId,
      MembershipStatus.ACTIVE,
    );
    this.logger.log(`Provisioned owner ${userId} in organization ${orgId}`);
  }

  /** OWNER membership with school admin and the seeded `admin` role. */
  private async upsertOwnerMembership(
    manager: EntityManager,
    orgId: string,
    userId: string,
    newStatus: MembershipStatus,
  ): Promise<void> {
    const memberships = manager.getRepository(Membership);
    const roles = manager.getRepository(Role);
    const userRoles = manager.getRepository(UserRole);

    // Owner membership: school admin; a new one starts in `newStatus`.
    const membership =
      (await memberships.findOne({ where: { orgId, userId } })) ??
      memberships.create({ orgId, userId, status: newStatus });
    membership.role = MembershipRole.OWNER;
    membership.isAdmin = true;
    if (newStatus === MembershipStatus.ACTIVE) {
      membership.status = MembershipStatus.ACTIVE;
    }
    await memberships.save(membership);

    // Grant the seeded `admin` role (best-effort; isAdmin already bootstraps
    // full access if the role is missing).
    const adminRole = await roles.findOne({
      where: { orgId, name: ADMIN_ROLE_NAME },
    });
    if (adminRole) {
      const existing = await userRoles.findOne({
        where: { orgId, userId, roleId: adminRole.id },
      });
      if (!existing) {
        await userRoles.save(
          userRoles.create({ orgId, userId, roleId: adminRole.id }),
        );
      }
    }
  }

  /**
   * Delivers the activation link. Best-effort: MailService swallows transport
   * errors, and the raw token is still returned to the API caller.
   */
  async sendActivationEmail(
    recipient: OwnerRecipient,
    orgSlug: string,
    token: string,
  ): Promise<void> {
    if (!recipient.email) {
      this.logger.warn('Owner has no email address; activation link not sent');
      return;
    }
    await this.mailService.sendActivationEmail(
      recipient.email,
      recipient.name,
      token,
      orgSlug,
    );
  }
}
