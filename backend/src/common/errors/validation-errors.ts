import { BadRequestException } from '@nestjs/common';
import type { ValidationError } from 'class-validator';

/** One invalid field of a request body or query. */
export interface FieldValidationError {
  /** Dotted path: `name`, `address.line1`, `items.0.amount`. */
  path: string;
  /** class-validator constraint names (`isNotEmpty`, `maxLength`, …). */
  constraints: string[];
  /** English messages, one per constraint (the frontend translates by constraint). */
  messages: string[];
}

/** Flattens nested class-validator errors into one entry per field. */
export function fieldErrors(
  errors: ValidationError[],
  parent = '',
): FieldValidationError[] {
  return errors.flatMap((error) => {
    const path = parent ? `${parent}.${error.property}` : error.property;
    const own = error.constraints
      ? [
          {
            path,
            constraints: Object.keys(error.constraints),
            messages: Object.values(error.constraints).map((message) =>
              // Nested messages name only the last property: name the path.
              parent
                ? `${path}${message.slice(error.property.length)}`
                : message,
            ),
          },
        ]
      : [];
    return [...own, ...fieldErrors(error.children ?? [], path)];
  });
}

/**
 * The global `ValidationPipe`'s error: the usual `message` array (English
 * sentences, as before) plus `fields`, which forms use to show each error
 * under its field. `GlobalExceptionFilter` gives it `VALIDATION_FAILED`.
 */
export function validationException(errors: ValidationError[]) {
  const fields = fieldErrors(errors);
  return new BadRequestException({
    message: fields.flatMap((field) => field.messages),
    error: 'Bad Request',
    code: 'VALIDATION_FAILED',
    fields,
  });
}
