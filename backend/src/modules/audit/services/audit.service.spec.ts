import { RequestContext } from '~/shared/request-context/request-context.service';
import { AUDIT_ACTIONS } from '../audit-actions';
import { AuditLogRepository } from '../repositories/audit-log.repository';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  let service: AuditService;
  let repo: { saveNew: jest.Mock };

  beforeEach(() => {
    repo = { saveNew: jest.fn() };
    const context = {
      current: () => ({
        orgId: 'org-1',
        userId: 'u1',
        isAdmin: true,
        sessionId: 's1',
        ip: '198.51.100.1',
        userAgent: 'jest',
        requestId: 'req-1',
      }),
    };
    service = new AuditService(
      repo as unknown as AuditLogRepository,
      context as unknown as RequestContext,
    );
  });

  it('writes one row through the tenant repository', async () => {
    await service.record({
      action: AUDIT_ACTIONS.ROLE_DELETED,
      entityType: 'role',
      entityId: 'r1',
      before: { name: 'coach' },
    });

    expect(repo.saveNew).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'role.deleted',
        entityId: 'r1',
        before: { name: 'coach' },
        after: null,
        actorUserId: 'u1',
        ip: '198.51.100.1',
        requestId: 'req-1',
      }),
    );
  });
});
