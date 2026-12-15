import { createHmac, randomUUID } from 'node:crypto';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { SessionService } from '~/modules/auth/services/session.service';
import { CacheStore } from '~/shared/cache';
import { BullJobQueue, JobQueue } from '~/shared/queue';

/** Where the dashboard is served (outside Nest's router, so prefix included). */
export const QUEUE_BOARD_PATH = '/api/platform/queues/board';
export const QUEUE_BOARD_COOKIE = 'queue_board';

const TICKET_AUDIENCE = 'queue-board:ticket';
const COOKIE_AUDIENCE = 'queue-board';
const TICKET_TTL_SECONDS = 60;
const COOKIE_TTL_SECONDS = 60 * 60;

interface BoardTokenPayload {
  /** Platform user id. */
  u: string;
  /** Platform session the board was opened from; revoking it closes the board. */
  s: string;
  jti?: string;
}

/**
 * The Bull Board dashboard for platform staff with `queues:manage` (BullMQ only; with the
 * inline queue it isn't mounted). A browser page can't send the bearer
 * token, so access is a one-time ticket from `POST /platform/queues/ticket`,
 * traded on first load for an HttpOnly cookie scoped to the board's path.
 * Tickets and cookies are signed with a key derived from `JWT_SECRET`, so
 * they never pass as access tokens (and access tokens never pass here).
 */
@Injectable()
export class QueueBoardService {
  private readonly logger = new Logger(QueueBoardService.name);
  private readonly jwt: JwtService;
  private router?: RequestHandler;

  constructor(
    config: ConfigService,
    private readonly queue: JobQueue,
    private readonly sessions: SessionService,
    private readonly cache: CacheStore,
  ) {
    const secret = config.get<string>('jwt.secret');
    if (!secret) throw new Error('jwt.secret is not configured');
    this.jwt = new JwtService({
      secret: createHmac('sha256', secret).update('queue-board').digest('hex'),
    });
  }

  /** True when the app runs BullMQ, so there is something to show. */
  get enabled(): boolean {
    return this.queue instanceof BullJobQueue;
  }

  /** A one-time link (path only) that opens the board for this session. */
  async issueTicket(
    userId: string,
    sessionId: string,
  ): Promise<{ url: string; expiresIn: number }> {
    if (!this.enabled) {
      throw new NotFoundException({
        message: 'The queue dashboard needs the BullMQ queue driver.',
        code: 'QUEUE_BOARD_DISABLED',
      });
    }
    const ticket = await this.jwt.signAsync(
      { u: userId, s: sessionId, jti: randomUUID() },
      { audience: TICKET_AUDIENCE, expiresIn: TICKET_TTL_SECONDS },
    );
    return {
      url: `${QUEUE_BOARD_PATH}?ticket=${encodeURIComponent(ticket)}`,
      expiresIn: TICKET_TTL_SECONDS,
    };
  }

  /** Express handler mounted at `QUEUE_BOARD_PATH` by `configureApp`. */
  readonly handle = (req: Request, res: Response, next: NextFunction): void => {
    void this.authorize(req, res)
      .then((ok) => {
        if (!ok) return;
        // The board's page uses inline styles and Google Fonts (its scripts
        // are all same-origin files); relax helmet's policy for this path only.
        res.setHeader(
          'Content-Security-Policy',
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
        );
        this.boardRouter()(req, res, next);
      })
      .catch(next);
  };

  /**
   * Trades a ticket for the cookie (then redirects to drop it from the URL),
   * or checks the cookie. Answers the request itself when access is refused.
   */
  private async authorize(req: Request, res: Response): Promise<boolean> {
    const ticket = req.query.ticket;
    if (typeof ticket === 'string') {
      const payload = await this.verify(ticket, TICKET_AUDIENCE);
      if (!payload?.jti || !(await this.consumeTicket(payload.jti))) {
        this.refuse(res);
        return false;
      }
      if (!(await this.sessions.isActive(payload.s))) {
        this.refuse(res);
        return false;
      }
      const cookie = await this.jwt.signAsync(
        { u: payload.u, s: payload.s },
        { audience: COOKIE_AUDIENCE, expiresIn: COOKIE_TTL_SECONDS },
      );
      res.cookie(QUEUE_BOARD_COOKIE, cookie, {
        httpOnly: true,
        secure: req.secure,
        // Lax: sent on the top-level redirect that follows; never on
        // cross-site POSTs, so the board's actions aren't open to CSRF.
        sameSite: 'lax',
        path: QUEUE_BOARD_PATH,
        maxAge: COOKIE_TTL_SECONDS * 1000,
      });
      res.redirect(303, `${QUEUE_BOARD_PATH}/`);
      return false;
    }

    const token = readCookie(req, QUEUE_BOARD_COOKIE);
    const payload = token
      ? await this.verify(token, COOKIE_AUDIENCE)
      : undefined;
    if (!payload || !(await this.sessions.isActive(payload.s))) {
      this.refuse(res);
      return false;
    }
    return true;
  }

  private async verify(
    token: string,
    audience: string,
  ): Promise<BoardTokenPayload | undefined> {
    try {
      const payload = await this.jwt.verifyAsync<BoardTokenPayload>(token, {
        audience,
      });
      return payload.u && payload.s ? payload : undefined;
    } catch {
      return undefined;
    }
  }

  /** False when the ticket was already used. */
  private async consumeTicket(jti: string): Promise<boolean> {
    const key = `queue-board:ticket:${jti}`;
    if (await this.cache.get(key)) return false;
    await this.cache.set(key, true, TICKET_TTL_SECONDS);
    return true;
  }

  private refuse(res: Response): void {
    res
      .status(401)
      .type('html')
      .send(
        '<!doctype html><title>Queue dashboard</title><p>Your access to the queue dashboard has expired or is not valid. Open it again from the platform admin.</p>',
      );
  }

  private boardRouter(): RequestHandler {
    if (!this.router) {
      const adapter = new ExpressAdapter();
      adapter.setBasePath(QUEUE_BOARD_PATH);
      createBullBoard({
        queues: (this.queue as BullJobQueue)
          .allQueues()
          .map((q) => new BullMQAdapter(q)),
        serverAdapter: adapter,
        options: { uiConfig: { boardTitle: 'School ERP queues' } },
      });
      this.router = adapter.getRouter() as RequestHandler;
      this.logger.log(`Queue dashboard mounted at ${QUEUE_BOARD_PATH}`);
    }
    return this.router;
  }
}

function readCookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return undefined;
}
