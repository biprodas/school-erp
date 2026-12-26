import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DocumentBuilder,
  type OpenAPIObject,
  SwaggerModule,
} from '@nestjs/swagger';
import type { SwaggerConfig } from './swagger.config';

/**
 * `StudentController` + `findAll` → `studentFindAll`: the name generated
 * clients give the request function and its hooks (web-2, orval).
 */
export const operationId = (controllerKey: string, methodKey: string) => {
  const base = controllerKey.replace(/Controller$/, '');
  return `${base.charAt(0).toLowerCase()}${base.slice(1)}${methodKey.charAt(0).toUpperCase()}${methodKey.slice(1)}`;
};

const TENANT_HEADER = 'x-tenant-id';

type Operation = {
  parameters?: { in?: string; name?: string }[];
  security?: Record<string, string[]>[];
};

/**
 * Tenant controllers declare `x-tenant-id` with `@ApiHeader`, which makes it
 * a required parameter of every call in a generated client. The frontend's
 * BFF sets it, so the document carries it as the `x-tenant-id` security
 * scheme instead (Swagger UI still sends it after "Authorize").
 */
function tenantHeaderAsSecurity(doc: OpenAPIObject): OpenAPIObject {
  for (const item of Object.values(doc.paths)) {
    for (const op of Object.values(item as Record<string, Operation>)) {
      const params = op.parameters ?? [];
      const kept = params.filter(
        (p) => !(p.in === 'header' && p.name === TENANT_HEADER),
      );
      if (kept.length === params.length) continue;
      op.parameters = kept;
      op.security = op.security?.length
        ? op.security.map((req) => ({ ...req, [TENANT_HEADER]: [] }))
        : [{ [TENANT_HEADER]: [] }];
    }
  }
  return doc;
}

/** The OpenAPI document served at `/<path>` and `/<path>-json`. */
export function createOpenApiDocument(
  app: INestApplication,
  cfg: Pick<SwaggerConfig, 'title' | 'description' | 'version'>,
): OpenAPIObject {
  const doc = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle(cfg.title)
      .setDescription(cfg.description)
      .setVersion(cfg.version)
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'platform-jwt',
      )
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'tenant-jwt',
      )
      .addApiKey(
        { type: 'apiKey', in: 'header', name: TENANT_HEADER },
        TENANT_HEADER,
      )
      .build(),
    { operationIdFactory: operationId },
  );
  return tenantHeaderAsSecurity(doc);
}

export function setupSwagger(app: INestApplication): SwaggerConfig | null {
  const cfg = app.get(ConfigService).get<SwaggerConfig>('swagger');
  if (!cfg?.enabled) return null;

  const document = createOpenApiDocument(app, cfg);
  SwaggerModule.setup(cfg.path, app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  return cfg;
}
