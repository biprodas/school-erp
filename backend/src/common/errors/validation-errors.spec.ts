import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsDefined,
  IsInt,
  IsNotEmpty,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { validationException } from './validation-errors';

class AddressDto {
  @IsDefined()
  @IsString()
  line1: string;
}

class ItemDto {
  @IsInt()
  @Min(1)
  amount: number;
}

class BodyDto {
  @IsDefined()
  @IsNotEmpty()
  @MaxLength(5)
  name: string;

  @ValidateNested()
  @Type(() => AddressDto)
  address: AddressDto;

  @ValidateNested({ each: true })
  @Type(() => ItemDto)
  items: ItemDto[];
}

const pipe = new ValidationPipe({
  whitelist: true,
  transform: true,
  skipUndefinedProperties: true,
  forbidNonWhitelisted: true,
  exceptionFactory: validationException,
});

async function failure(body: object) {
  const error: unknown = await (
    pipe.transform(body, {
      type: 'body',
      metatype: BodyDto,
    }) as Promise<unknown>
  ).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(BadRequestException);
  return (error as BadRequestException).getResponse() as {
    code: string;
    message: string[];
    fields: { path: string; constraints: string[]; messages: string[] }[];
  };
}

describe('validationException', () => {
  it('lists each invalid field by path, nested and in arrays', async () => {
    const body = await failure({
      name: 'Too long a name',
      address: {},
      items: [{ amount: 3 }, { amount: 0 }],
      extra: true,
    });

    expect(body.code).toBe('VALIDATION_FAILED');
    const byPath = Object.fromEntries(
      body.fields.map((f) => [f.path, f.constraints]),
    );
    expect(byPath).toEqual({
      name: ['maxLength'],
      'address.line1': ['isDefined'],
      'items.1.amount': ['min'],
      extra: ['whitelistValidation'],
    });
  });

  it('keeps the English messages, naming nested fields by path', async () => {
    const body = await failure({ name: 'ok', address: {} });
    expect(body.message).toContain(
      'address.line1 should not be null or undefined',
    );
    expect(body.fields[0].messages).toContain(
      'address.line1 should not be null or undefined',
    );
  });
});
