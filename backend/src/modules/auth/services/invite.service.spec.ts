import { MembershipStatus } from '~/modules/memberships/enums/membership-status.enum';
import type { OrgUserService } from '~/modules/users/services/org-user.service';
import type { MailService } from '~/shared/mail/mail.service';
import { fakeTenantDataSource } from '~/tenancy/tenant-datasource.testing';
import { AuthTokenType } from '~/common/tokens/auth-token-type.enum';
import type { AuthTokenRepository } from '../repositories/auth-token.repository';
import { temporaryPassword } from '~/common/identity/password';
import { InviteService } from './invite.service';

describe('InviteService', () => {
  let orgUsers: {
    addMember: jest.Mock;
    activateMembership: jest.Mock;
    addRoles: jest.Mock;
    findManageable: jest.Mock;
  };
  let tokens: { saveNew: jest.Mock; retire: jest.Mock };
  let mail: { sendActivationEmail: jest.Mock };
  let accounts: {
    findByIdentifier: jest.Mock;
    findByIds: jest.Mock;
    setTemporaryPassword: jest.Mock;
  };
  let members: { findByUserId: jest.Mock };
  let credentials: { hasOwnPassword: jest.Mock };
  let sessions: { revokeAllForUser: jest.Mock };
  let service: InviteService;

  beforeEach(() => {
    orgUsers = {
      addMember: jest.fn().mockResolvedValue({
        userId: 'u-1',
        createdAccount: true,
        account: { id: 'u-1', email: 'rina@school.test' },
      }),
      activateMembership: jest.fn(),
      addRoles: jest.fn(),
      findManageable: jest.fn(),
    };
    tokens = { saveNew: jest.fn(), retire: jest.fn() };
    mail = { sendActivationEmail: jest.fn() };
    accounts = {
      findByIdentifier: jest.fn().mockResolvedValue(null),
      findByIds: jest
        .fn()
        .mockResolvedValue([
          { id: 'u-3', phone: '+8801711000003', email: null },
        ]),
      setTemporaryPassword: jest.fn(),
    };
    members = { findByUserId: jest.fn().mockResolvedValue(null) };
    credentials = { hasOwnPassword: jest.fn().mockResolvedValue(false) };
    sessions = { revokeAllForUser: jest.fn() };
    service = new InviteService(
      orgUsers as unknown as OrgUserService,
      tokens as unknown as AuthTokenRepository,
      accounts as never,
      members as never,
      credentials as never,
      sessions as never,
      { record: jest.fn() } as never,
      mail as unknown as MailService,
      {
        getSection: jest.fn().mockResolvedValue({ language: 'hi' }),
      } as never,
      fakeTenantDataSource(),
      { orgId: 'org-a', orgSlug: 'acme' } as never,
    );
  });

  describe('inviting again', () => {
    const member = (status: MembershipStatus, email: string | null) => ({
      status,
      user: { id: 'u-3', name: 'Rina', email },
    });

    it('sends a new link and ends the older ones', async () => {
      orgUsers.findManageable.mockResolvedValue(
        member(MembershipStatus.PENDING, 'rina@school.test'),
      );
      await expect(service.reinvite('u-3')).resolves.toMatchObject({
        delivery: 'email',
      });
      expect(tokens.retire).toHaveBeenCalledWith(
        'u-3',
        AuthTokenType.ACTIVATION,
      );
      expect(mail.sendActivationEmail).toHaveBeenCalledTimes(1);
    });

    it('makes a new slip for someone with only a phone', async () => {
      orgUsers.findManageable.mockResolvedValue(
        member(MembershipStatus.ACTIVE, null),
      );
      members.findByUserId.mockResolvedValue({ id: 'm-3' });
      await expect(service.reinvite('u-3')).resolves.toMatchObject({
        delivery: 'slip',
      });
    });

    it('refuses suspended members and people with their own password', async () => {
      orgUsers.findManageable.mockResolvedValue(
        member(MembershipStatus.SUSPENDED, 'rina@school.test'),
      );
      await expect(service.reinvite('u-3')).rejects.toMatchObject({
        response: { code: 'MEMBER_NOT_ACTIVE' },
      });
      orgUsers.findManageable.mockResolvedValue(
        member(MembershipStatus.ACTIVE, 'rina@school.test'),
      );
      credentials.hasOwnPassword.mockResolvedValue(true);
      await expect(service.reinvite('u-3')).rejects.toMatchObject({
        response: { code: 'PASSWORD_ALREADY_SET' },
      });
      expect(mail.sendActivationEmail).not.toHaveBeenCalled();
    });
  });

  it('emails an activation link and leaves the membership pending', async () => {
    const result = await service.invite({
      name: 'Rina',
      email: 'rina@school.test',
    });

    expect(orgUsers.addMember).toHaveBeenCalledWith(
      expect.objectContaining({
        status: MembershipStatus.PENDING,
        password: undefined,
      }),
    );
    expect(tokens.saveNew).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u-1',
        type: AuthTokenType.ACTIVATION,
      }),
    );
    const [to, , rawToken, slug, locale] = mail.sendActivationEmail.mock
      .calls[0] as string[];
    expect([to, slug, locale]).toEqual(['rina@school.test', 'acme', 'hi']);
    expect(rawToken).toMatch(/^[0-9a-f]{64}$/);
    expect(result).toMatchObject({ userId: 'u-1', delivery: 'email' });
  });

  it('returns a one-time slip password for phone-only invites', async () => {
    orgUsers.addMember.mockResolvedValue({
      userId: 'u-2',
      createdAccount: true,
      account: { id: 'u-2', email: null },
    });

    const result = await service.invite({
      name: 'Karim',
      phone: '01712345678',
    });

    const [[input]] = orgUsers.addMember.mock.calls as [
      [{ password: string; status: string }],
    ];
    expect(input.status).toBe(MembershipStatus.ACTIVE);
    expect(result).toEqual({
      userId: 'u-2',
      delivery: 'slip',
      temporaryPassword: input.password,
    });
    expect(mail.sendActivationEmail).not.toHaveBeenCalled();
    expect(tokens.saveNew).not.toHaveBeenCalled();
  });

  it('links an existing account and activates the membership', async () => {
    orgUsers.addMember.mockResolvedValue({
      userId: 'u-3',
      createdAccount: false,
      account: { id: 'u-3', email: 'old@school.test' },
    });

    const result = await service.invite({
      name: 'Old',
      email: 'old@school.test',
    });

    expect(orgUsers.activateMembership).toHaveBeenCalledWith('u-3');
    expect(result).toEqual({ userId: 'u-3', delivery: 'existing_account' });
    expect(mail.sendActivationEmail).not.toHaveBeenCalled();
  });
  describe('provision (portal accounts)', () => {
    it('makes an active membership and defers the activation email', async () => {
      const result = await service.provision({
        name: 'Rina',
        email: 'rina@school.test',
        portalRole: 'guardian',
        membership: 'active',
      });

      expect(orgUsers.addMember).toHaveBeenCalledWith(
        expect.objectContaining({
          status: MembershipStatus.ACTIVE,
          portalRole: 'guardian',
          password: undefined,
        }),
      );
      expect(mail.sendActivationEmail).not.toHaveBeenCalled();
      await result.sendMail();
      expect(mail.sendActivationEmail).toHaveBeenCalledTimes(1);
    });

    it('gives phone-only people no password until a slip is issued', async () => {
      orgUsers.addMember.mockResolvedValue({
        userId: 'u-3',
        createdAccount: true,
        account: { id: 'u-3', email: null },
      });

      const result = await service.provision({
        name: 'Karim',
        phone: '01712345678',
        portalRole: 'guardian',
        membership: 'active',
        phoneSlip: false,
      });

      expect(result.delivery).toBe('none');
      expect(orgUsers.addMember).toHaveBeenCalledWith(
        expect.objectContaining({ password: undefined }),
      );
    });

    it('adds the role to someone already a member here', async () => {
      accounts.findByIdentifier.mockResolvedValue({ id: 'teacher-1' });
      members.findByUserId.mockResolvedValue({ userId: 'teacher-1' });

      const result = await service.provision({
        name: 'Karim',
        phone: '01712345678',
        portalRole: 'guardian',
        linkExistingMember: true,
      });

      expect(result).toMatchObject({
        userId: 'teacher-1',
        delivery: 'existing_member',
      });
      expect(orgUsers.addRoles).toHaveBeenCalledWith(
        'teacher-1',
        undefined,
        'guardian',
      );
      expect(orgUsers.addMember).not.toHaveBeenCalled();
    });
  });

  describe('issueSlip', () => {
    it('sets a temporary password for a member without their own', async () => {
      members.findByUserId.mockResolvedValue({ userId: 'u-3' });

      const { temporaryPassword: password, signInWith } =
        await service.issueSlip('u-3');

      expect(password).toHaveLength(10);
      expect(signInWith).toBe('+8801711000003');
      expect(accounts.setTemporaryPassword).toHaveBeenCalledWith(
        'u-3',
        expect.stringMatching(/^\$2[aby]\$/),
      );
      expect(sessions.revokeAllForUser).toHaveBeenCalledWith('u-3');
    });

    it('refuses once the person chose a password', async () => {
      members.findByUserId.mockResolvedValue({ userId: 'u-3' });
      credentials.hasOwnPassword.mockResolvedValue(true);

      await expect(service.issueSlip('u-3')).rejects.toMatchObject({
        response: { code: 'PASSWORD_ALREADY_SET' },
      });
      expect(accounts.setTemporaryPassword).not.toHaveBeenCalled();
    });
  });
});

describe('temporaryPassword', () => {
  it('uses only unambiguous characters', () => {
    const pw = temporaryPassword(200);
    expect(pw).toHaveLength(200);
    expect(pw).not.toMatch(/[0O1lI]/);
  });
});
