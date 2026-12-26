import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import type { OpenAPIObject } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';

/**
 * Writes `backend/openapi.json`, the document web-2 generates its API client
 * from. It loads the `nest build` output in `dist-openapi/` (`npm run
 * openapi` builds it first), because the Swagger CLI plugin only runs in
 * the Nest compiler. No database is contacted: the DataSources are stubbed.
 *
 * Operations without a response schema are listed in
 * `openapi.untyped.json`, a list that should only shrink. `--check` fails
 * when an operation is untyped but not listed (document it) or listed but
 * typed now (remove it, or run with `--update-baseline`).
 */

// Minimal valid config, set before the app module is loaded.
Object.assign(process.env, {
  NODE_ENV: 'test',
  DB_HOST: 'localhost',
  DB_USERNAME: 'openapi',
  DB_PASSWORD: 'openapi',
  DB_NAME: 'openapi',
  DB_APP_USERNAME: '',
  JWT_SECRET: 'openapi-document-secret-at-least-32-characters',
  LOG_LEVEL: 'silent',
});

const dist = join(__dirname, '..', 'dist-openapi');
const out = join(__dirname, '..', 'openapi.json');
const baselineFile = join(__dirname, '..', 'openapi.untyped.json');

type JsonSchema = { $ref?: string; type?: string; properties?: object };
type Operation = {
  operationId: string;
  'x-empty-response'?: boolean;
  responses?: Record<
    string,
    { content?: Record<string, { schema?: JsonSchema }> }
  >;
};

/** Operations whose success response has no useful schema. */
export function untypedOperations(doc: OpenAPIObject): string[] {
  const missing: string[] = [];
  for (const [path, item] of Object.entries(doc.paths)) {
    for (const [method, op] of Object.entries(
      item as Record<string, Operation>,
    )) {
      if (op['x-empty-response']) continue;
      const success = Object.entries(op.responses ?? {}).find(([status]) =>
        /^[23]/.test(status),
      );
      if (success && /^(204|3)/.test(success[0])) continue;
      const schema = success?.[1].content?.['application/json']?.schema;
      const bare =
        !schema ||
        (schema.type === 'object' && !schema.properties && !schema.$ref);
      if (bare) missing.push(`${method.toUpperCase()} ${path}`);
    }
  }
  return missing;
}

async function main() {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { AppModule } = require(
    join(dist, 'app.module'),
  ) as typeof import('../src/app.module');
  const { TENANT_POOL_DATASOURCE } = require(
    join(dist, 'tenancy', 'tenancy.constants'),
  ) as typeof import('../src/tenancy/tenancy.constants');
  const { createOpenApiDocument } = require(
    join(dist, 'config', 'swagger.setup'),
  ) as typeof import('../src/config/swagger.setup');
  /* eslint-enable @typescript-eslint/no-require-imports */

  const stubDataSource = {
    getRepository: () => ({}),
    entityMetadatas: [],
    options: {},
    isInitialized: true,
    destroy: () => Promise.resolve(),
  };
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(getDataSourceToken())
    .useValue(stubDataSource)
    .overrideProvider(TENANT_POOL_DATASOURCE)
    .useValue(stubDataSource)
    .compile();
  const app: INestApplication = moduleRef.createNestApplication({
    logger: false,
  });
  app.setGlobalPrefix('api');
  await app.init();
  const doc = createOpenApiDocument(app, {
    title: 'School ERP API',
    description: 'Tenant, portal and platform endpoints of the School ERP.',
    version: '1.0.0',
  });
  await app.close();

  writeFileSync(out, `${JSON.stringify(doc, null, 2)}\n`);
  const missing = untypedOperations(doc).sort();
  console.log(
    `openapi.json: ${Object.keys(doc.paths).length} paths, ${missing.length} operations without a response schema`,
  );

  if (process.argv.includes('--update-baseline')) {
    writeFileSync(baselineFile, `${JSON.stringify(missing, null, 2)}\n`);
    console.log(`openapi.untyped.json: ${missing.length} operations`);
    return;
  }
  if (!process.argv.includes('--check')) return;
  const baseline = new Set<string>(
    existsSync(baselineFile)
      ? (JSON.parse(readFileSync(baselineFile, 'utf8')) as string[])
      : [],
  );
  const added = missing.filter((op) => !baseline.has(op));
  const fixed = [...baseline].filter((op) => !missing.includes(op));
  if (added.length) {
    console.error(
      `Document these responses (a class return type, @ApiPaginatedResponse or @ApiEmptyResponse):\n${added.join('\n')}`,
    );
  }
  if (fixed.length) {
    console.error(
      `Typed now, remove from openapi.untyped.json:\n${fixed.join('\n')}`,
    );
  }
  if (added.length || fixed.length) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
