import { applyDecorators, type Type } from '@nestjs/common';
import {
  ApiExtension,
  ApiExtraModels,
  ApiOkResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { PaginationMeta } from '../dto/paginated.dto';

// Response schemas in the OpenAPI document describe the envelope's payload,
// which is what the frontend's client returns after unwrapping it
// (`ResponseEnvelopeInterceptor`).

/**
 * Documents a handler that returns `Paginated<Model>`. The HTTP body is
 * `{ …, data: Model[], meta }`; the client hands back `{ items, meta }`.
 */
export const ApiPaginatedResponse = (model: Type<unknown>) =>
  applyDecorators(
    ApiExtraModels(model, PaginationMeta),
    ApiOkResponse({
      description: 'One page: `data` holds the items, `meta` the page.',
      schema: {
        type: 'object',
        required: ['items', 'meta'],
        properties: {
          items: { type: 'array', items: { $ref: getSchemaPath(model) } },
          meta: { $ref: getSchemaPath(PaginationMeta) },
        },
      },
    }),
  );

/**
 * Documents a handler that returns nothing (`data` is absent), so the
 * `npm run openapi:check` coverage check knows it is meant to be empty.
 */
export const ApiEmptyResponse = () =>
  applyDecorators(
    ApiOkResponse({ description: 'No payload.' }),
    ApiExtension('x-empty-response', true),
  );

/**
 * Documents a handler that returns `Model | null` (a record that may not
 * exist yet). The Swagger plugin can't infer a nullable class, so without
 * this the response would be an empty object schema.
 */
export const ApiNullableResponse = (model: Type<unknown>) =>
  applyDecorators(
    ApiExtraModels(model),
    ApiOkResponse({
      description: 'The record, or null when there is none.',
      schema: { nullable: true, allOf: [{ $ref: getSchemaPath(model) }] },
    }),
  );
