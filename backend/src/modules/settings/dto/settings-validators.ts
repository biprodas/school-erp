import { ValidationOptions, registerDecorator } from 'class-validator';
import {
  assertValidPattern,
  usesClassCode,
} from '~/modules/numbering/numbering-pattern';

/*
 * Settings DTOs are patches: the global ValidationPipe runs with
 * `skipUndefinedProperties`, so a field left out is not validated, while
 * `null` is validated (and rejected) like any other value. Fields where
 * `null` means "clear it" add `@IsOptional()`; nested objects add
 * `@IsObject()`, since `@ValidateNested()` alone would accept an array.
 */

/**
 * A numbering pattern with exactly one `{SEQ}` (see `formatNumber`).
 * `{CLASS}` is refused unless the number is given out for a class: a
 * receipt or an employee has none, so issuing it would fail.
 */
export function IsNumberingPattern({
  allowClass = false,
  ...options
}: ValidationOptions & { allowClass?: boolean } = {}) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isNumberingPattern',
      target: object.constructor,
      propertyName,
      options: {
        message: `${propertyName} must have exactly one {SEQ}, and only {YYYY}, {YY}, {MM}${allowClass ? ' or {CLASS}' : ''} besides`,
        ...options,
      },
      validator: {
        validate(value: unknown) {
          if (typeof value !== 'string' || value.length > 40) return false;
          try {
            assertValidPattern(value);
            return allowClass || !usesClassCode(value);
          } catch {
            return false;
          }
        },
      },
    });
}
