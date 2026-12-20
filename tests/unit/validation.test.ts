import {
  FIELD_LIMITS,
  isValidEmail,
  normalizeInquiry,
  validateField,
  validateInquiry,
  type InquiryInput,
} from '../../src/lib/contact/validation';

const VALID: InquiryInput = {
  name: 'Ada Lovelace',
  email: 'ada@company.com',
  project: 'Weather API',
  question: 'How do I gate one endpoint with x402?',
};

describe('normalizeInquiry', () => {
  it('trims every field and keeps inner whitespace of the question', () => {
    const result = normalizeInquiry({
      name: '  Ada  ',
      email: ' ada@company.com ',
      project: '  ',
      question: '  line one\n\nline two  ',
    });
    expect(result).toEqual({
      name: 'Ada',
      email: 'ada@company.com',
      project: '',
      question: 'line one\n\nline two',
    });
  });

  it('treats missing or non-string values as empty strings', () => {
    expect(normalizeInquiry({ name: 42, email: null })).toEqual({
      name: '',
      email: '',
      project: '',
      question: '',
    });
  });

  it('returns a new object without mutating the input', () => {
    const raw = Object.freeze({ name: ' Ada ', email: 'a@b.co', project: '', question: 'x' });
    const result = normalizeInquiry(raw);
    expect(result).not.toBe(raw);
    expect(raw.name).toBe(' Ada ');
  });
});

describe('isValidEmail', () => {
  it.each(['you@company.com', 'first.last+tag@sub.domain.io', 'a@b.co'])('accepts %s', (email) => {
    expect(isValidEmail(email)).toBe(true);
  });

  it.each(['', 'plain', 'no-at.com', 'a@b', 'a@@b.co', 'a b@c.co', 'a@b..co', '@b.co', 'a@.co'])(
    'rejects %j',
    (email) => {
      expect(isValidEmail(email)).toBe(false);
    },
  );
});

describe('validateField', () => {
  it('requires a name between 2 and 80 characters', () => {
    expect(validateField('name', '')).toBe('Enter your name.');
    expect(validateField('name', 'A')).toBe('Name needs at least 2 characters.');
    expect(validateField('name', 'Ad')).toBeNull();
    expect(validateField('name', 'a'.repeat(FIELD_LIMITS.name.max))).toBeNull();
    expect(validateField('name', 'a'.repeat(FIELD_LIMITS.name.max + 1))).toBe(
      'Name can’t exceed 80 characters.',
    );
  });

  it('requires a well-formed email of at most 254 characters', () => {
    expect(validateField('email', '')).toBe('Enter your email address.');
    expect(validateField('email', 'ada@')).toBe('Enter an email address like you@company.com.');
    expect(validateField('email', 'ada@company.com')).toBeNull();
    const tooLong = `${'a'.repeat(250)}@b.co`;
    expect(validateField('email', tooLong)).toBe('Email can’t exceed 254 characters.');
  });

  it('accepts an empty project and caps it at 120 characters', () => {
    expect(validateField('project', '')).toBeNull();
    expect(validateField('project', 'a'.repeat(120))).toBeNull();
    expect(validateField('project', 'a'.repeat(121))).toBe('Keep this under 120 characters.');
  });

  it('requires a question between 10 and 2000 characters', () => {
    expect(validateField('question', '')).toBe('Write your question.');
    expect(validateField('question', 'too short')).toBe(
      'Add a little more detail (at least 10 characters).',
    );
    expect(validateField('question', 'a'.repeat(10))).toBeNull();
    expect(validateField('question', 'a'.repeat(2001))).toBe(
      'Keep your question under 2000 characters.',
    );
  });
});

describe('validateInquiry', () => {
  it('passes a complete inquiry', () => {
    expect(validateInquiry(VALID)).toEqual({ valid: true, errors: {} });
  });

  it('reports every invalid field in form order', () => {
    const result = validateInquiry({ name: '', email: 'nope', project: '', question: 'hi' });
    expect(result.valid).toBe(false);
    expect(Object.keys(result.errors)).toEqual(['name', 'email', 'question']);
  });
});
