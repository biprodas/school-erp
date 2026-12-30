import { randomInt, randomUUID } from 'crypto';
import { Like } from 'typeorm';
import { addDays, localDate } from '~/shared/dates/local-date';
import { InlineJobQueue, JobQueue } from '~/shared/queue';
import { CommunicationScheduler } from '~/modules/notices/communication.scheduler';
import { Organization } from '~/modules/organizations/entities/organization.entity';
import { OrganizationType } from '~/modules/organizations/enums/organization-type.enum';
import { OrganizationService } from '~/modules/organizations/services/organization.service';
import { User } from '~/modules/users/entities/user.entity';
import { UserStatus } from '~/modules/users/enums/user-status.enum';
import { SessionService } from '~/modules/auth/services/session.service';
import { bootApp, data, error, type E2eApp } from './support/app';
import { MemoryStorage, withMemoryStorage } from './support/storage';

jest.setTimeout(240_000);

/** A 1×1 PNG. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

interface Row {
  id: string;
  [key: string]: unknown;
}
interface Child {
  studentId: string;
  name: string;
}
interface NotificationRow {
  type: string;
  title: string;
  link: string | null;
  data: Record<string, string>;
}

type Key = 'a' | 'b';

/**
 * M7 acceptance (backend plan 11, PRD 6.13/6.14/6.22): a guardian with two
 * children sees only them (and nothing staff-only), notices reach their
 * audience with read receipts, results and payments notify the family,
 * dues hold results back, leave from the portal, children at two schools
 * through a handoff, the communication log, dashboards, the public home
 * page and background report exports.
 */
describe('Portal, notices and notifications (e2e)', () => {
  let e: E2eApp;
  const storage = new MemoryStorage();
  const runId = randomUUID().slice(0, 8);
  const phoneBase = `01${randomInt(3, 10)}${String(randomInt(0, 1_000_000)).padStart(6, '0')}`;
  const phone = (i: number) => `${phoneBase}${String(i).padStart(2, '0')}`;
  const today = localDate('Asia/Dhaka');
  const Y = Number(today.slice(0, 4));
  const guardianEmail = `m7-g-${runId}@e2e.test`;

  const schools: Record<Key, { org: Organization; token: string }> =
    {} as never;
  const ids: Record<string, string> = {};
  const students: Record<string, string> = {};
  const tokens: Record<string, string> = {};

  const as = (token: string, org: Organization) => {
    const req = (
      method: 'get' | 'post' | 'patch' | 'put' | 'delete',
      url: string,
    ) =>
      e
        .http()
        [method](url)
        .set('x-tenant-id', org.slug)
        .set('Authorization', `Bearer ${token}`);
    return {
      get: (url: string) => req('get', url),
      post: (url: string, body: object = {}) => req('post', url).send(body),
      patch: (url: string, body: object) => req('patch', url).send(body),
      put: (url: string, body: object) => req('put', url).send(body),
      delete: (url: string) => req('delete', url),
    };
  };
  const admin = (k: Key = 'a') => as(schools[k].token, schools[k].org);
  const guardian = () => as(tokens.g, schools.a.org);
  const other = () => as(tokens.h, schools.a.org);
  const drain = () => e.app.get<JobQueue, InlineJobQueue>(JobQueue).drain();
  const created = async (res: Promise<{ body: unknown }>) =>
    data<Row>(await res).id;
  const dispatch = async () => {
    await e.app
      .get(CommunicationScheduler)
      .runOnce(new Date(), [schools.a.org.id]);
    await drain();
  };
  const notificationsOf = async (who: () => ReturnType<typeof guardian>) =>
    data<NotificationRow[]>(
      await who().get('/api/notifications?limit=100').expect(200),
    );

  async function signIn(userId: string, k: Key, isAdmin = false) {
    await e.rootDs
      .getRepository(User)
      .update(
        { id: userId },
        { status: UserStatus.ACTIVE, mustChangePassword: false },
      );
    const { sessionId } = await e.app
      .get(SessionService)
      .start(userId, schools[k].org.id);
    return e.jwt.sign({
      sub: userId,
      orgId: schools[k].org.id,
      isAdmin,
      sid: sessionId,
    });
  }

  async function makeSchool(k: Key) {
    const users = e.rootDs.getRepository(User);
    const owner = await users.save(
      users.create({
        email: `m7-${k}-${runId}@e2e.test`,
        name: `Owner ${k}`,
        password: 'not-used',
        status: UserStatus.ACTIVE,
      }),
    );
    const org = await e.rootDs.transaction((manager) =>
      e.app.get(OrganizationService).createForSignup(manager, {
        name: `E2E M7 ${k} ${runId}`,
        slug: `e2e-m7-${k}-${runId}`,
        type: OrganizationType.SCHOOL,
        ownerUserId: owner.id,
      }),
    );
    const { sessionId } = await e.app
      .get(SessionService)
      .start(owner.id, org.id);
    schools[k] = {
      org,
      token: e.jwt.sign({
        sub: owner.id,
        orgId: org.id,
        isAdmin: true,
        sid: sessionId,
      }),
    };
    ids[`year-${k}`] = await created(
      admin(k)
        .post('/api/academic-years', {
          name: `${Y}`,
          startDate: `${Y}-01-01`,
          endDate: `${Y}-12-31`,
          isCurrent: true,
        })
        .expect(201),
    );
    ids[`class-${k}`] = await created(
      admin(k).post('/api/classes', { name: 'Class 6', level: 6 }).expect(201),
    );
    for (const name of ['A', 'B']) {
      ids[`${k}${name}`] = await created(
        admin(k)
          .post('/api/sections', {
            academicYearId: ids[`year-${k}`],
            classId: ids[`class-${k}`],
            name,
          })
          .expect(201),
      );
    }
  }

  async function enrol(k: Key, key: string, section: string, roll: string) {
    students[key] = await created(
      admin(k)
        .post('/api/students', {
          classId: ids[`class-${k}`],
          firstName: key,
          lastName: 'Child',
        })
        .expect(201),
    );
    await admin(k)
      .post('/api/enrollments', {
        studentId: students[key],
        academicYearId: ids[`year-${k}`],
        classId: ids[`class-${k}`],
        sectionId: ids[`${k}${section}`],
        rollNo: roll,
      })
      .expect(201);
  }

  /** A guardian (made, or found by phone) linked to the students. */
  async function family(
    k: Key,
    keys: string[],
    g: { name: string; phone: string; email?: string },
  ) {
    let guardianId: string | null = null;
    for (const key of keys) {
      const link: { guardianId: string } = data<{ guardianId: string }>(
        await admin(k)
          .post(`/api/students/${students[key]}/guardians`, {
            ...(guardianId ? { guardianId } : { createGuardian: g }),
            relation: 'father',
            isPrimary: true,
          })
          .expect(201),
      );
      guardianId = link.guardianId;
    }
    const [row] = await e.rootDs.query<{ user_id: string }[]>(
      'SELECT user_id FROM guardians WHERE id = $1',
      [guardianId],
    );
    return { guardianId: guardianId!, userId: row.user_id };
  }

  beforeAll(async () => {
    e = await bootApp(withMemoryStorage(storage), { PDF_NO_SANDBOX: 'true' });
    await makeSchool('a');
    await makeSchool('b');
    await enrol('a', 's1', 'A', '1');
    await enrol('a', 's2', 'A', '2');
    await enrol('a', 's3', 'B', '1');
    await enrol('b', 'b1', 'A', '1');
    const g = await family('a', ['s1', 's2'], {
      name: 'Rahim',
      phone: phone(1),
      email: guardianEmail,
    });
    ids.guardianUser = g.userId;
    const h = await family('a', ['s3'], { name: 'Karim', phone: phone(2) });
    // The same guardian at school B: one account, two memberships.
    const gb = await family('b', ['b1'], {
      name: 'Rahim',
      phone: phone(1),
      email: guardianEmail,
    });
    expect(gb.userId).toBe(g.userId);
    tokens.g = await signIn(g.userId, 'a');
    tokens.h = await signIn(h.userId, 'a');
  });

  afterAll(async () => {
    if (e?.rootDs.isInitialized) {
      await e.rootDs
        .getRepository(Organization)
        .delete({ slug: Like(`e2e-m7-%-${runId}`) });
      await e.rootDs
        .getRepository(User)
        .delete({ email: Like(`m7-%-${runId}@e2e.test`) });
      await e.rootDs.query(`DELETE FROM users WHERE phone LIKE $1`, [
        `+880${phoneBase.slice(1)}%`,
      ]);
    }
    await e?.close();
  });

  it('[tenant-isolation] shows a guardian only their two children, and nothing staff-only', async () => {
    const children = data<Child[]>(
      await guardian().get('/api/portal/children').expect(200),
    );
    expect(children.map((c) => c.studentId).sort()).toEqual(
      [students.s1, students.s2].sort(),
    );
    await guardian()
      .get(`/api/portal/children/${students.s1}/dashboard`)
      .expect(200);
    for (const url of [
      `/api/portal/children/${students.s3}/dashboard`,
      `/api/portal/children/${students.s3}/fees`,
      `/api/portal/children/${students.s3}/attendance`,
      `/api/portal/children/${students.b1}/results`,
    ]) {
      await guardian().get(url).expect(404);
    }
    for (const url of [
      '/api/students',
      `/api/students/${students.s1}`,
      '/api/invoices',
      `/api/invoices/statement/${students.s1}`,
      `/api/attendance/sections/${ids.aA}`,
      '/api/result-definitions',
      '/api/communication-log',
      '/api/dashboards/admin',
    ]) {
      await guardian().get(url).expect(403);
    }
  });

  it('delivers notices to their audience, with read receipts and a notification', async () => {
    const sectionNotice = await created(
      admin()
        .post('/api/notices', {
          title: 'Class 6A picnic',
          body: 'The picnic is on Thursday.',
          audience: { type: 'section', ids: [ids.aA] },
        })
        .expect(201),
    );
    await admin()
      .post('/api/notices', {
        title: 'Staff meeting',
        body: 'At 2 pm.',
        audience: { type: 'staff' },
      })
      .expect(201);
    await admin()
      .post('/api/notices', {
        title: 'Admission open',
        body: 'Admissions for next year are open.',
        audience: { type: 'all' },
        isPublic: true,
        pinned: true,
      })
      .expect(201);
    await admin()
      .post('/api/notices', {
        title: 'Later',
        body: 'Not yet.',
        audience: { type: 'all' },
        publishAt: new Date(Date.now() + 86_400_000).toISOString(),
      })
      .expect(201);
    const missingIds = await admin()
      .post('/api/notices', {
        title: 'x',
        body: 'y',
        audience: { type: 'section' },
      })
      .expect(400);
    expect(error(missingIds).code).toBe('AUDIENCE_IDS_REQUIRED');

    const titles = async (who: () => ReturnType<typeof guardian>) =>
      data<{ title: string }[]>(
        await who().get('/api/portal/notices').expect(200),
      ).map((n) => n.title);
    expect(await titles(guardian)).toEqual([
      'Admission open',
      'Class 6A picnic',
    ]);
    expect(await titles(other)).toEqual(['Admission open']);
    await other().get(`/api/portal/notices/${sectionNotice}`).expect(404);

    await drain();
    // Reading a notice clears its notification, and no other.
    const unread = async () =>
      data<NotificationRow[]>(
        await guardian()
          .get('/api/notifications?limit=100&unreadOnly=true')
          .expect(200),
      ).map((n) => n.link);
    const link = `/notices/${sectionNotice}`;
    const before = await unread();
    expect(before).toContain(link);
    await guardian().post(`/api/notices/${sectionNotice}/read`).expect(200);
    expect(await unread()).toEqual(before.filter((l) => l !== link));
    const all = data<NotificationRow[]>(
      await guardian()
        .get('/api/notifications?limit=100&unreadOnly=false')
        .expect(200),
    );
    expect(all.map((n) => n.link)).toContain(link);
    const reads = data<{ audience: number; read: number }>(
      await admin().get(`/api/notices/${sectionNotice}/reads`).expect(200),
    );
    expect(reads).toMatchObject({ audience: 1, read: 1 });

    await drain();
    const mine = await notificationsOf(guardian);
    expect(
      mine.filter((n) => n.type === 'noticePublished').map((n) => n.title),
    ).toEqual(
      expect.arrayContaining([
        'Notice: Class 6A picnic',
        'Notice: Admission open',
      ]),
    );
    expect((await notificationsOf(other)).map((n) => n.title)).not.toContain(
      'Notice: Class 6A picnic',
    );

    const home = data<{ name: string; notices: { title: string }[] }>(
      await e
        .http()
        .get(`/api/public/organizations/${schools.a.org.slug}/home`)
        .expect(200),
    );
    expect(home.notices.map((n) => n.title)).toEqual(['Admission open']);

    // The school decides what the page shows (PRD 6.24).
    const homeNow = async () =>
      data<Record<string, unknown>>(
        await e
          .http()
          .get(`/api/public/organizations/${schools.a.org.slug}/home`)
          .expect(200),
      );
    expect(await homeNow()).toMatchObject({
      principal: null,
      admission: null,
      facts: [],
      highlights: [],
    });
    await admin()
      .patch('/api/settings/profile', {
        principalName: 'Rahima Begum',
        homePage: {
          about: 'Since 1990',
          tagline: 'Learning for life',
          principalMessage: 'Welcome to our school.',
          facts: [{ value: '1,200', label: 'Students' }],
          highlights: [{ title: 'Science labs' }],
          admission: { open: true, note: 'Class 6 to 9' },
          showNotices: false,
          showAddress: false,
        },
      })
      .expect(200);
    expect(await homeNow()).toMatchObject({
      enabled: true,
      about: 'Since 1990',
      tagline: 'Learning for life',
      heroImageUrl: null,
      principal: {
        name: 'Rahima Begum',
        photoUrl: null,
        message: 'Welcome to our school.',
      },
      facts: [{ value: '1,200', label: 'Students' }],
      highlights: [{ title: 'Science labs' }],
      admission: { note: 'Class 6 to 9' },
      address: null,
      notices: [],
    });
    await admin()
      .patch('/api/settings/profile', { homePage: { enabled: false } })
      .expect(200);
    const off = await homeNow();
    expect(off).toMatchObject({ enabled: false, name: schools.a.org.name });
    expect(off).not.toHaveProperty('notices');
    expect(off).not.toHaveProperty('contact');
  });

  it('lets managers follow a notice from draft to expiry, and says whom it reaches', async () => {
    const options = data<{
      schoolWide: boolean;
      roles: Row[];
      sections: { id: string; name: string; className: string }[];
    }>(await admin().get('/api/notices/audiences').expect(200));
    expect(options.schoolWide).toBe(true);
    expect(options.roles.map((r) => r.name)).toContain('teacher');
    expect(options.sections).toEqual([
      { id: ids.aA, name: 'A', className: 'Class 6' },
      { id: ids.aB, name: 'B', className: 'Class 6' },
    ]);
    const reach = data<{ people: number }>(
      await admin()
        .post('/api/notices/reach', { type: 'section', ids: [ids.aA] })
        .expect(200),
    );
    expect(reach.people).toBe(1);
    const people = data<{ userId: string; phoneEnding: string }[]>(
      await admin().get('/api/notices/people?q=rAhI').expect(200),
    );
    expect(people).toMatchObject([
      { userId: ids.guardianUser, phoneEnding: phone(1).slice(-4) },
    ]);
    expect(
      data<Row[]>(await admin().get('/api/notices/people?q=%25%25')),
    ).toEqual([]);

    const { fileId } = data<{ fileId: string }>(
      await e
        .http()
        .post('/api/notices/attachments')
        .set('x-tenant-id', schools.a.org.slug)
        .set('Authorization', `Bearer ${schools.a.token}`)
        .attach('file', PNG, 'routine.png')
        .expect(201),
    );
    const later = new Date(Date.now() + 86_400_000);
    const body = {
      title: 'Exam routine',
      body: 'See the attached routine.',
      audience: { type: 'section', ids: [ids.aA] },
      publishAt: later.toISOString(),
      attachmentFileIds: [fileId],
    };
    const early = await admin()
      .post('/api/notices', { ...body, expiresAt: new Date().toISOString() })
      .expect(400);
    expect(error(early).code).toBe('NOTICE_EXPIRES_TOO_EARLY');
    const badFile = await admin()
      .post('/api/notices', { ...body, attachmentFileIds: [randomUUID()] })
      .expect(400);
    expect(error(badFile).code).toBe('INVALID_ATTACHMENT');

    // Scheduled: its manager opens it and its file, its audience doesn't.
    const id = await created(admin().post('/api/notices', body).expect(201));
    const details = () => admin().get(`/api/notices/${id}/details`).expect(200);
    expect(data<Row>(await details())).toMatchObject({
      status: 'scheduled',
      audienceTargets: [{ id: ids.aA, name: 'Class 6 A' }],
      authorName: 'Owner a',
      canEdit: true,
      attachments: [{ fileId, name: 'routine.png', mime: 'image/png' }],
    });
    await admin()
      .get(`/api/notices/${id}/details/attachments/${fileId}`)
      .expect(200);
    await guardian().get(`/api/notices/${id}`).expect(404);
    await guardian().get(`/api/notices/${id}/details`).expect(403);
    const listed = async (query: string) =>
      data<Row[]>(await admin().get(`/api/notices?${query}`).expect(200)).map(
        (n) => n.title,
      );
    expect(await listed('status=scheduled')).toEqual(
      expect.arrayContaining(['Exam routine', 'Later']),
    );
    expect(await listed('status=live&q=ROUTINE')).toEqual([]);

    // Published now: read by its audience, without naming the audience.
    await admin()
      .patch(`/api/notices/${id}`, { publishAt: new Date().toISOString() })
      .expect(200);
    expect(await listed('status=live&q=ROUTINE')).toEqual(['Exam routine']);
    const seen = data<Row>(
      await guardian().get(`/api/notices/${id}`).expect(200),
    );
    expect(seen).toMatchObject({
      read: false,
      attachments: [{ name: 'routine.png' }],
    });
    expect(seen).not.toHaveProperty('audience');
    await guardian()
      .get(`/api/notices/${id}/attachments/${fileId}`)
      .expect(200);
    const again = await admin()
      .patch(`/api/notices/${id}`, { publishAt: later.toISOString() })
      .expect(409);
    expect(error(again).code).toBe('NOTICE_PUBLISHED');

    const reads = async () =>
      data<{ read: number; readers: Row[]; unread: Row[] }>(
        await admin().get(`/api/notices/${id}/reads`).expect(200),
      );
    expect(await reads()).toMatchObject({
      read: 0,
      readers: [],
      unread: [{ userId: ids.guardianUser, name: 'Rahim' }],
    });
    await guardian().post(`/api/notices/${id}/read`).expect(200);
    expect(await reads()).toMatchObject({
      read: 1,
      readers: [{ userId: ids.guardianUser }],
      unread: [],
    });
  });

  it('[tenant-isolation] keeps a teacher to their sections and their own notices', async () => {
    const employee = await created(
      admin()
        .post('/api/employees', {
          firstName: 'Salma',
          lastName: 'Khatun',
          phone: phone(9),
        })
        .expect(201),
    );
    await admin()
      .post('/api/class-teachers', {
        sectionId: ids.aB,
        employeeId: employee,
        isPrimary: true,
      })
      .expect(201);
    const role = data<Row[]>(
      await admin().get('/api/roles?limit=100').expect(200),
    ).find((r) => r.name === 'teacher')!;
    const { userId } = data<{ userId: string }>(
      await admin()
        .post(`/api/employees/${employee}/invite`, { roleIds: [role.id] })
        .expect(201),
    );
    const token = await signIn(userId, 'a');
    const teacher = () => as(token, schools.a.org);

    expect(
      data<Row>(await teacher().get('/api/notices/audiences').expect(200)),
    ).toEqual({
      schoolWide: false,
      roles: [],
      classes: [],
      groups: [],
      sections: [{ id: ids.aB, name: 'B', className: 'Class 6' }],
    });
    expect(
      data<Row[]>(await teacher().get('/api/notices/people?q=Rahim')),
    ).toEqual([]);
    const send = (extra: object) =>
      teacher().post('/api/notices', {
        title: 'Homework',
        body: 'Page 12.',
        audience: { type: 'section', ids: [ids.aB] },
        ...extra,
      });
    for (const audience of [
      { type: 'all' },
      { type: 'section', ids: [ids.aA] },
    ]) {
      expect(error(await send({ audience }).expect(403)).code).toBe(
        'AUDIENCE_OUT_OF_SCOPE',
      );
      await teacher().post('/api/notices/reach', audience).expect(403);
    }
    expect(error(await send({ isPublic: true }).expect(403)).code).toBe(
      'NOTICE_PUBLIC_SCHOOL_WIDE',
    );
    const mine = await created(send({}).expect(201));

    const managed = data<Row[]>(
      await teacher().get('/api/notices').expect(200),
    );
    expect(managed.map((n) => n.id)).toEqual([mine]);
    const [theirs] = data<Row[]>(
      await admin().get('/api/notices?q=Class 6A picnic').expect(200),
    );
    await teacher().get(`/api/notices/${theirs.id}/details`).expect(404);
    await teacher().get(`/api/notices/${theirs.id}/reads`).expect(404);
    await teacher()
      .patch(`/api/notices/${theirs.id}`, { title: 'Changed' })
      .expect(404);
    // Another school sees neither.
    await admin('b').get(`/api/notices/${mine}/details`).expect(404);
    await admin('b').get(`/api/notices/${mine}/reads`).expect(404);
    expect(
      data<Row[]>(await admin('b').get('/api/notices?limit=100').expect(200)),
    ).toEqual([]);
  });

  it('notifies each family when results are published, and dues hold them back', async () => {
    await admin().post('/api/grading-systems/templates/bd-gpa-5').expect(201);
    const subject = await created(
      admin()
        .post('/api/subjects', { name: `Bangla ${runId}` })
        .expect(201),
    );
    await admin()
      .post('/api/class-subjects', {
        classId: ids['class-a'],
        subjectId: subject,
        academicYearId: ids['year-a'],
        subjectType: 'compulsory',
      })
      .expect(201);
    const exam = await created(
      admin()
        .post('/api/exams', {
          academicYearId: ids['year-a'],
          name: 'Half-yearly',
        })
        .expect(201),
    );
    await admin()
      .post(`/api/exams/${exam}/subjects`, { classIds: [ids['class-a']] })
      .expect(200);
    await admin().post(`/api/exams/${exam}/open`).expect(200);
    const sheets = data<{ id: string; sectionId: string }[]>(
      await admin().get(`/api/exams/${exam}/mark-sheets`).expect(200),
    );
    for (const sheet of sheets) {
      const grid = data<{
        subject: { components: { id: string }[] };
        students: { enrollmentId: string }[];
      }>(await admin().get(`/api/mark-sheets/${sheet.id}/marks`).expect(200));
      await admin()
        .put(`/api/mark-sheets/${sheet.id}/marks`, {
          entries: grid.students.map((s) => ({
            enrollmentId: s.enrollmentId,
            componentId: grid.subject.components[0].id,
            value: 75,
          })),
        })
        .expect(200);
      await admin().post(`/api/mark-sheets/${sheet.id}/submit`).expect(200);
    }
    await admin()
      .post('/api/mark-sheets/approve', {
        markSheetIds: sheets.map((s) => s.id),
      })
      .expect(200);
    await drain();
    const [definition] = data<Row[]>(
      await admin().get(`/api/result-definitions?examId=${exam}`).expect(200),
    );
    await admin()
      .post(`/api/result-definitions/${definition.id}/publish`)
      .expect(200);
    await dispatch();

    const results = (await notificationsOf(guardian)).filter(
      (n) => n.type === 'resultPublished',
    );
    expect(results.map((n) => n.data.studentId).sort()).toEqual(
      [students.s1, students.s2].sort(),
    );
    expect(results.map((n) => n.link).sort()).toEqual(
      [students.s1, students.s2]
        .map((id) => `/student/results?child=${id}`)
        .sort(),
    );
    expect(
      (await notificationsOf(other)).filter(
        (n) => n.type === 'resultPublished',
      ),
    ).toHaveLength(1);
    // A second run sends nothing new.
    await dispatch();
    expect(
      (await notificationsOf(guardian)).filter(
        (n) => n.type === 'resultPublished',
      ),
    ).toHaveLength(2);

    const shown = data<{
      blocked: boolean;
      results: { id: string; grade: string }[];
    }>(
      await guardian()
        .get(`/api/portal/children/${students.s1}/results`)
        .expect(200),
    );
    expect(shown).toMatchObject({
      blocked: false,
      reason: null,
      results: [
        {
          name: 'Half-yearly',
          sessionName: `${Y}`,
          className: 'Class 6',
          percentage: 75,
          grade: 'A',
          passed: true,
        },
      ],
    });
    ids.result = shown.results[0].id;
    // Positions follow what the school prints on report cards.
    const detail = async () =>
      data<{ positionClass: number | null; subjects: unknown[] }>(
        await guardian()
          .get(`/api/portal/children/${students.s1}/results/${ids.result}`)
          .expect(200),
      );
    const open = await detail();
    expect(open.subjects).toMatchObject([{ marks: 75, grade: 'A' }]);
    expect(open.positionClass).not.toBeNull();
    await admin()
      .patch('/api/settings/results', { reportCard: { showPosition: false } })
      .expect(200);
    expect((await detail()).positionClass).toBeNull();
    await admin()
      .patch('/api/settings/results', { reportCard: { showPosition: true } })
      .expect(200);
    await other()
      .get(`/api/portal/children/${students.s1}/results/${ids.result}`)
      .expect(404);

    // An overdue bill holds results back while blockResultsOnDues is on.
    await admin()
      .patch('/api/settings/fees', { blockResultsOnDues: true })
      .expect(200);
    ids.invoice = await created(
      admin()
        .post('/api/invoices', {
          studentId: students.s1,
          dueDate: `${Y}-01-01`,
          lines: [{ description: 'Session fee', amount: 50_000 }],
        })
        .expect(201),
    );
    const held = data<{ blocked: boolean }>(
      await guardian()
        .get(`/api/portal/children/${students.s1}/results`)
        .expect(200),
    );
    expect(held.blocked).toBe(true);
    const card = await guardian()
      .get(
        `/api/portal/children/${students.s1}/results/${ids.result}/report-card`,
      )
      .expect(403);
    expect(error(card).code).toBe('RESULTS_HELD_FOR_DUES');
  });

  it('confirms a payment to the family and lets them download the receipt', async () => {
    const fees = async () =>
      data<{
        outstanding: number;
        overdue: number;
        invoices: Row[];
        payments: Row[];
      }>(
        await guardian()
          .get(`/api/portal/children/${students.s1}/fees`)
          .expect(200),
      );
    // A bill cancelled by staff, with a reason, never reaches the family.
    const wrong = await created(
      admin()
        .post('/api/invoices', {
          studentId: students.s1,
          note: 'Staff note',
          lines: [{ description: 'Mistake', amount: 10_000 }],
        })
        .expect(201),
    );
    await admin()
      .post(`/api/invoices/${wrong}/cancel`, { reason: 'Wrong student' })
      .expect(200);
    const before = await fees();
    expect(before).toMatchObject({ outstanding: 50_000, payments: [] });
    expect(before.invoices).toEqual([
      {
        id: ids.invoice,
        number: expect.any(String) as string,
        period: today.slice(0, 7),
        dueDate: `${Y}-01-01`,
        status: 'open',
        netTotal: 50_000,
        adjustedTotal: 0,
        paid: 0,
        outstanding: 50_000,
        lines: [
          {
            id: expect.any(String) as string,
            description: 'Session fee',
            amount: 50_000,
            discount: 0,
          },
        ],
      },
    ]);
    expect(before.overdue).toBe(today > `${Y}-01-01` ? 50_000 : 0);
    const receipt = data<Row>(
      await admin()
        .post('/api/payments', {
          studentId: students.s1,
          channel: 'cash',
          amount: 50_000,
        })
        .expect(201),
    );
    await dispatch();
    const paid = (await notificationsOf(guardian)).find(
      (n) => n.type === 'paymentReceived',
    );
    expect(paid?.title).toBe('Payment received: 500.00 BDT');
    expect(paid?.link).toBe(`/student/fees?child=${students.s1}`);

    const payments = data<{ receiptId: string; amount: number }[]>(
      await guardian().get('/api/portal/payments').expect(200),
    );
    expect(payments).toEqual([
      expect.objectContaining({ receiptId: receipt.id, amount: 50_000 }),
    ]);
    const after = await fees();
    expect(after).toMatchObject({
      outstanding: 0,
      overdue: 0,
      invoices: [{ status: 'paid', paid: 50_000, outstanding: 0 }],
      payments: [{ receiptId: receipt.id, applied: 50_000 }],
    });
    await other().post(`/api/portal/receipts/${receipt.id}/pdf`).expect(404);
    const job = data<Row>(
      await guardian()
        .post(`/api/portal/receipts/${receipt.id}/pdf`)
        .expect(202),
    );
    await drain();
    const done = data<{ status: string }>(
      await guardian().get(`/api/jobs/${job.id}`).expect(200),
    );
    expect(done.status).toBe('succeeded');

    // Paid up: results are back.
    const shown = data<{ blocked: boolean }>(
      await guardian()
        .get(`/api/portal/children/${students.s1}/results`)
        .expect(200),
    );
    expect(shown.blocked).toBe(false);
  });

  it('applies for leave from the portal, with a file, and withdraws it', async () => {
    const base = `/api/portal/children/${students.s2}/leave`;
    const leave = data<Row>(
      await guardian()
        .post(base, { fromDate: today, reason: 'Fever' })
        .expect(201),
    );
    // Only what the family needs: not who decides it, nor the file's id.
    expect(leave).toEqual({
      id: expect.any(String) as string,
      fromDate: today,
      toDate: today,
      reason: 'Fever',
      status: 'pending',
      hasAttachment: false,
      decisionNote: null,
      decidedAt: null,
      createdAt: expect.any(String) as string,
    });
    const entered = data<{ appliedByUserId: string }>(
      await admin().get(`/api/student-leaves/${leave.id}`).expect(200),
    );
    expect(entered.appliedByUserId).toBe(ids.guardianUser);
    await guardian()
      .post(`/api/portal/children/${students.s3}/leave`, {
        fromDate: today,
        reason: 'x',
      })
      .expect(404);

    const upload = (token: string, url: string) =>
      e
        .http()
        .post(url)
        .set('x-tenant-id', schools.a.org.slug)
        .set('Authorization', `Bearer ${token}`)
        .attach('file', PNG, 'note.png');
    await guardian().get(`${base}/${leave.id}/attachment`).expect(404);
    const withFile = data<{ hasAttachment: boolean }>(
      await upload(tokens.g, `${base}/${leave.id}/attachment`).expect(200),
    );
    expect(withFile.hasAttachment).toBe(true);
    const link = data<{ url: string }>(
      await guardian().get(`${base}/${leave.id}/attachment`).expect(200),
    );
    expect(link.url).toBeTruthy();

    // Not another family's, nor under a sibling.
    const sibling = `/api/portal/children/${students.s1}/leave/${leave.id}`;
    const theirs = `/api/portal/children/${students.s3}/leave/${leave.id}`;
    for (const [token, url] of [
      [tokens.g, sibling],
      [tokens.h, theirs],
      [tokens.h, `${base}/${leave.id}`],
    ] as const) {
      await as(token, schools.a.org).get(`${url}/attachment`).expect(404);
      await upload(token, `${url}/attachment`).expect(404);
      await as(token, schools.a.org).post(`${url}/cancel`).expect(404);
    }

    const withdrawn = data<{ status: string }>(
      await guardian().post(`${base}/${leave.id}/cancel`).expect(200),
    );
    expect(withdrawn.status).toBe('cancelled');
    expect(
      error(
        await upload(tokens.g, `${base}/${leave.id}/attachment`).expect(409),
      ).code,
    ).toBe('LEAVE_NOT_PENDING');

    // A rejected one shows the class teacher's words.
    const second = data<Row>(
      await guardian()
        .post(base, { fromDate: today, reason: 'Wedding' })
        .expect(201),
    );
    await admin()
      .post(`/api/student-leaves/${second.id}/reject`, { note: 'Exam day' })
      .expect(200);
    const mine = data<Row[]>(await guardian().get(base).expect(200));
    expect(mine).toMatchObject([
      { id: second.id, status: 'rejected', decisionNote: 'Exam day' },
      { id: leave.id, status: 'cancelled' },
    ]);
  });

  it('logs every email with its status', async () => {
    await drain();
    const log = data<
      {
        channel: string;
        address: string;
        status: string;
        templateKey: string;
      }[]
    >(
      await admin()
        .get('/api/communication-log?channel=email&limit=100')
        .expect(200),
    );
    const toGuardian = log.filter((l) => l.address === guardianEmail);
    expect(toGuardian.length).toBeGreaterThan(0);
    expect(toGuardian.every((l) => l.status === 'sent')).toBe(true);
    expect(toGuardian.map((l) => l.templateKey)).toEqual(
      expect.arrayContaining([
        'noticePublished',
        'resultPublished',
        'paymentReceived',
      ]),
    );
    expect(e.mail.to(guardianEmail, 'deliverNotification').length).toBe(
      toGuardian.length,
    );
  });

  it('finds messages in the log by person, subject and school day [tenant-isolation]', async () => {
    interface Entry {
      id: string;
      channel: string;
      recipientName: string | null;
      address: string | null;
      subject: string;
      body: string | null;
      createdAt: string;
    }
    const log = async (query: string) =>
      data<Entry[]>(
        await admin()
          .get(`/api/communication-log?limit=100&${query}`)
          .expect(200),
      );
    const inApp = await log('channel=in_app&templateKey=paymentReceived');
    expect(inApp.length).toBeGreaterThan(0);
    // A name rather than the account's id, and the text that was shown.
    expect(inApp[0].recipientName).toBeTruthy();
    expect(inApp[0].address).toBeNull();
    expect(inApp[0].body).toContain('500.00 BDT');

    const byAddress = await log(`q=${encodeURIComponent(guardianEmail)}`);
    expect(byAddress.length).toBeGreaterThan(0);
    expect(byAddress.every((l) => l.address === guardianEmail)).toBe(true);
    const name = inApp[0].recipientName!;
    const byName = await log(`q=${encodeURIComponent(name.toUpperCase())}`);
    expect(byName.map((l) => l.id)).toContain(inApp[0].id);
    const bySubject = await log('q=6a%20picnic');
    expect(bySubject.length).toBeGreaterThan(0);
    expect(bySubject.every((l) => l.subject.includes('6A picnic'))).toBe(true);
    // Wildcards are plain characters.
    expect(await log('q=%25%25')).toEqual([]);

    // 23:30 on 9 March in Dhaka is 17:30 UTC; 00:30 on the 10th is still
    // the 9th in UTC.
    const [late, early] = byAddress;
    await e.rootDs.query(
      `UPDATE delivery_logs SET created_at = CASE id WHEN $1::uuid THEN '2020-03-09T17:30:00Z'::timestamptz ELSE '2020-03-09T18:30:00Z'::timestamptz END WHERE id IN ($1, $2)`,
      [late.id, early.id],
    );
    const day = async (date: string) =>
      (await log(`from=${date}&to=${date}`)).map((l) => l.id);
    expect(await day('2020-03-09')).toEqual([late.id]);
    expect(await day('2020-03-10')).toEqual([early.id]);

    // Pages don't overlap, and another school sees none of it.
    const first = await admin()
      .get('/api/communication-log?limit=2')
      .expect(200);
    const second = await admin()
      .get('/api/communication-log?limit=2&page=2')
      .expect(200);
    const seen = [...data<Entry[]>(first), ...data<Entry[]>(second)];
    expect(new Set(seen.map((l) => l.id)).size).toBe(4);
    const elsewhere = data<Entry[]>(
      await admin('b').get('/api/communication-log?limit=100').expect(200),
    ).map((l) => l.id);
    expect(seen.filter((l) => elsewhere.includes(l.id))).toEqual([]);
    await guardian().get('/api/communication-log').expect(403);
  });

  it("sends a school's own wording, and the default again once reset", async () => {
    interface Template {
      id: string | null;
      key: string;
      channel: string;
      locale: string;
      subject: string;
      defaultSubject: string;
      variables: string[];
    }
    const template = async (k: Key = 'a') =>
      data<Template[]>(
        await admin(k).get('/api/notification-templates').expect(200),
      ).find(
        (t) =>
          t.key === 'noticePublished' &&
          t.channel === 'inApp' &&
          t.locale === 'en',
      )!;
    const publish = async (title: string) => {
      await admin()
        .post('/api/notices', {
          title,
          body: 'Bring a pen.',
          audience: { type: 'guardians' },
        })
        .expect(201);
      await drain();
      return (await notificationsOf(guardian)).find((n) =>
        n.title.includes(title),
      )?.title;
    };
    const wording = {
      key: 'noticePublished',
      channel: 'inApp',
      locale: 'en',
      subject: 'From the head: {title}',
      body: '{summary}',
    };
    expect(await template()).toMatchObject({
      id: null,
      subject: 'Notice: {title}',
      variables: ['title', 'summary'],
    });
    const refused = await admin()
      .put('/api/notification-templates', { ...wording, body: '{sumary}' })
      .expect(400);
    expect(error(refused).code).toBe('UNKNOWN_PLACEHOLDER');

    await admin().put('/api/notification-templates', wording).expect(200);
    const own = await template();
    expect(own).toMatchObject({
      subject: 'From the head: {title}',
      defaultSubject: 'Notice: {title}',
    });
    expect((await template('b')).id).toBeNull();
    expect(await publish('Pen day')).toBe('From the head: Pen day');

    await admin('b')
      .delete(`/api/notification-templates/${own.id}`)
      .expect(404);
    await guardian()
      .delete(`/api/notification-templates/${own.id}`)
      .expect(403);
    await admin().delete(`/api/notification-templates/${own.id}`).expect(200);
    expect(await template()).toMatchObject({
      id: null,
      subject: 'Notice: {title}',
    });
    expect(await publish('Ink day')).toBe('Notice: Ink day');
    const audited = await e.rootDs.query<{ action: string }[]>(
      `SELECT action FROM audit_logs WHERE org_id = $1 AND entity_type = 'notification_template' ORDER BY seq`,
      [schools.a.org.id],
    );
    expect(audited.map((a) => a.action)).toEqual([
      'notification_template.updated',
      'notification_template.reset',
    ]);
  });

  it('switches a guardian to their other school through a handoff', async () => {
    const schoolsList = data<{ orgId: string; children: { name: string }[] }[]>(
      await guardian().get('/api/portal/schools').expect(200),
    );
    expect(schoolsList).toEqual([
      expect.objectContaining({
        orgId: schools.b.org.id,
        children: [expect.objectContaining({ name: 'b1 Child' })],
      }),
    ]);
    const handoff = data<{ code: string; redirectUrl: string }>(
      await guardian()
        .post('/api/portal/handoff', { orgId: schools.b.org.id })
        .expect(200),
    );
    expect(handoff.redirectUrl).toContain(`/auth/handoff?code=`);
    const session = data<{ access_token: string }>(
      await e
        .http()
        .post('/api/auth/handoff')
        .set('x-tenant-id', schools.b.org.slug)
        .send({ code: handoff.code })
        .expect(200),
    );
    const there = as(session.access_token, schools.b.org);
    const children = data<Child[]>(
      await there.get('/api/portal/children').expect(200),
    );
    expect(children.map((c) => c.studentId)).toEqual([students.b1]);
  });

  it('serves the role dashboards and background report exports', async () => {
    const dash = data<{
      enrollment: { total: number };
      collection: { today: { total: number } };
      dues: { outstanding: number };
    }>(await admin().get('/api/dashboards/admin').expect(200));
    expect(dash.enrollment.total).toBe(3);
    expect(dash.collection.today.total).toBe(50_000);
    const accountant = data<{ recentPayments: unknown[] }>(
      await admin().get('/api/dashboards/accountant').expect(200),
    );
    expect(accountant.recentPayments).toHaveLength(1);
    const teacher = data<{ sections: unknown[]; pendingMarkSheets: unknown[] }>(
      await admin().get('/api/dashboards/teacher').expect(200),
    );
    expect(teacher.sections.length).toBe(2);

    const job = data<Row>(
      await admin()
        .post('/api/reports/exports', { report: 'fees.dues' })
        .expect(202),
    );
    await drain();
    const done = data<{ status: string; downloadUrl: string | null }>(
      await admin().get(`/api/jobs/${job.id}`).expect(200),
    );
    expect(done).toMatchObject({ status: 'succeeded' });
    expect(done.downloadUrl).toBeTruthy();
    const exported = await e.rootDs.query<unknown[]>(
      `SELECT 1 FROM audit_logs WHERE org_id = $1 AND action = 'data.exported' AND entity_type = 'report'`,
      [schools.a.org.id],
    );
    expect(exported).toHaveLength(1);
  });

  it('keeps notifications per user and marks them read', async () => {
    const before = data<{ unread: number }>(
      await guardian().get('/api/notifications/unread-count').expect(200),
    );
    expect(before.unread).toBeGreaterThan(0);
    await guardian().post('/api/notifications/read-all').expect(200);
    const after = data<{ unread: number }>(
      await guardian().get('/api/notifications/unread-count').expect(200),
    );
    expect(after.unread).toBe(0);
    const [someone] = await e.rootDs.query<{ id: string }[]>(
      `SELECT id FROM notifications WHERE org_id = $1 AND user_id <> $2 LIMIT 1`,
      [schools.a.org.id, ids.guardianUser],
    );
    await guardian().post(`/api/notifications/${someone.id}/read`).expect(404);
  });

  it('shows a month of a child with its holidays, and the session so far', async () => {
    await admin()
      .post('/api/holidays', {
        name: 'Founders day',
        type: 'school',
        dateFrom: `${Y - 1}-12-30`,
        dateTo: `${Y}-01-01`,
      })
      .expect(201);
    const month = async (key: string, value: string) =>
      data<{
        from: string;
        to: string;
        tally: { days: number; absent: number; percentage: number | null };
        days: { date: string; countsAs: string }[];
        holidays: { name: string }[];
        session: { from: string; days: number } | null;
      }>(
        await guardian()
          .get(
            `/api/portal/children/${students[key]}/attendance?month=${value}`,
          )
          .expect(200),
      );
    const january = await month('s1', `${Y}-01`);
    expect(january).toMatchObject({
      from: `${Y}-01-01`,
      to: `${Y}-01-31`,
      session: { from: `${Y}-01-01` },
    });
    expect(january.holidays).toEqual([
      {
        name: 'Founders day',
        nameBn: null,
        dateFrom: `${Y - 1}-12-30`,
        dateTo: `${Y}-01-01`,
      },
    ]);

    // A register on the last school day: s1 is absent, s2 present.
    const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
    const day = weekday === 5 ? addDays(today, -1) : today;
    const s1 = data<(Child & { enrollment: { id: string } })[]>(
      await guardian().get('/api/portal/children').expect(200),
    ).find((c) => c.studentId === students.s1)!;
    await admin()
      .put(`/api/attendance/sections/${ids.aA}?date=${day}`, {
        records: [{ enrollmentId: s1.enrollment.id, status: 'absent' }],
      })
      .expect(200);
    const absent = await month('s1', day.slice(0, 7));
    expect(absent.tally).toMatchObject({ days: 1, absent: 1, percentage: 0 });
    expect(absent.days).toMatchObject([{ date: day, countsAs: 'absent' }]);
    expect(absent.session).toMatchObject({ days: 1 });
    expect((await month('s2', day.slice(0, 7))).tally).toMatchObject({
      days: 1,
      percentage: 100,
    });

    await guardian()
      .get(`/api/portal/children/${students.s1}/attendance?month=${Y}-13`)
      .expect(400);
  });
});
