import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { ParseObjectIdPipe } from './parse-object-id.pipe';

describe('ParseObjectIdPipe', () => {
  let pipe: ParseObjectIdPipe;

  beforeEach(() => {
    pipe = new ParseObjectIdPipe();
  });

  it('should return a valid 24-hex ObjectId unchanged', () => {
    const id = new Types.ObjectId().toHexString();
    expect(pipe.transform(id)).toBe(id);
    expect(pipe.transform(id.toUpperCase())).toBe(id.toUpperCase());
  });

  it('should throw BadRequestException for malformed IDs, container codes, and 12-byte strings', () => {
    const invalidInputs = [
      '',
      'invalid-id',
      '#CN-9823',
      'V-2026-014',
      '123456789012', // 12-char string accepted by raw bson ObjectId constructor
      'zzzzzzzzzzzzzzzzzzzzzzzz',
      '672f0b9f91a24d0012ab34c', // 23 chars
      '672f0b9f91a24d0012ab34cde', // 25 chars
    ];

    for (const input of invalidInputs) {
      expect(() => pipe.transform(input)).toThrow(BadRequestException);
      expect(() => pipe.transform(input)).toThrow('Identificador inválido');
    }
  });

  it('should reject non-string values safely', () => {
    expect(() => pipe.transform(undefined as unknown as string)).toThrow(
      BadRequestException,
    );
    expect(() => pipe.transform(null as unknown as string)).toThrow(
      BadRequestException,
    );
  });
});
