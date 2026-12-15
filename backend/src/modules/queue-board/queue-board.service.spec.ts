import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import express from 'express';
import request from 'supertest';
import type { SessionService } from '~/modules/auth/services/session.service';
import { MemoryCacheStore } from '~/shared/cache';
import { BullJobQueue, type JobQueue } from '~/shared/queue';
import { InlineJobQueue } from '~/shared/queue';
import {
  QUEUE_BOARD_COOKIE,
  QUEUE_BOARD_PATH,
  QueueBoardService,
} from './queue-board.service';

const SECRET = 'x'.repeat(40);

/** A BullJobQueue without Redis: the board only needs its queue list. */
function fakeBullQueue(): JobQueue {
  const queue = Object.create(BullJobQueue.prototype) as BullJobQueue;
  queue.allQueues = () => [];
  return queue;
}

function setup(opts: { active?: boolean; queue?: JobQueue } = {}) {
  const sessions = {
    isActive: jest.fn().mockResolvedValue(opts.active ?? true),
  };
  const service = new QueueBoardService(
    new ConfigService({ jwt: { secret: SECRET } }),
    opts.queue ?? fakeBullQueue(),
    sessions as unknown as SessionService,
    new MemoryCacheStore(),
  );
  const app = express();
  app.use(QUEUE_BOARD_PATH, service.handle);
  return { service, sessions, app };
}

function cookieFrom(res: request.Response): string {
  const raw = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const line = raw.find((c) => c.startsWith(`${QUEUE_BOARD_COOKIE}=`));
  if (!line) throw new Error('no board cookie');
  return line.split(';')[0];
}

describe('QueueBoardService', () => {
  it('trades a ticket for a path-scoped HttpOnly cookie, then serves the board', async () => {
    const { service, app } = setup();
    const { url } = await service.issueTicket('user-1', 'sid-1');

    const opened = await request(app).get(url);
    expect(opened.status).toBe(303);
    expect(opened.headers.location).toBe(`${QUEUE_BOARD_PATH}/`);
    const setCookie = ([] as string[])
      .concat(opened.headers['set-cookie'] ?? [])
      .join(';');
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(setCookie).toContain(`Path=${QUEUE_BOARD_PATH}`);

    const page = await request(app)
      .get(`${QUEUE_BOARD_PATH}/`)
      .set('Cookie', cookieFrom(opened));
    expect(page.status).toBe(200);
    expect(page.text).toContain('School ERP queues');
  });

  it('refuses a ticket used twice', async () => {
    const { service, app } = setup();
    const { url } = await service.issueTicket('user-1', 'sid-1');
    await request(app).get(url).expect(303);
    await request(app).get(url).expect(401);
  });

  it('refuses requests without a cookie, or with a forged one', async () => {
    const { app } = setup();
    await request(app).get(`${QUEUE_BOARD_PATH}/`).expect(401);
    await request(app)
      .get(`${QUEUE_BOARD_PATH}/api/queues`)
      .set('Cookie', `${QUEUE_BOARD_COOKIE}=not-a-token`)
      .expect(401);
  });

  it('refuses tokens signed with the plain JWT secret (access tokens)', async () => {
    const { app } = setup();
    const accessLike = new JwtService({ secret: SECRET }).sign(
      { u: 'user-1', s: 'sid-1' },
      { audience: 'queue-board' },
    );
    await request(app)
      .get(`${QUEUE_BOARD_PATH}/`)
      .set('Cookie', `${QUEUE_BOARD_COOKIE}=${accessLike}`)
      .expect(401);
    await request(app)
      .get(`${QUEUE_BOARD_PATH}?ticket=${accessLike}`)
      .expect(401);
  });

  it('closes the board once the platform session is revoked', async () => {
    const { service, sessions, app } = setup();
    const { url } = await service.issueTicket('user-1', 'sid-1');
    const opened = await request(app).get(url).expect(303);

    sessions.isActive.mockResolvedValue(false);
    await request(app)
      .get(`${QUEUE_BOARD_PATH}/`)
      .set('Cookie', cookieFrom(opened))
      .expect(401);
    expect(sessions.isActive).toHaveBeenLastCalledWith('sid-1');
  });

  it('is off with the inline queue driver', async () => {
    const { service } = setup({
      queue: new InlineJobQueue({} as never),
    });
    expect(service.enabled).toBe(false);
    await expect(service.issueTicket('user-1', 'sid-1')).rejects.toThrow(
      NotFoundException,
    );
  });
});
