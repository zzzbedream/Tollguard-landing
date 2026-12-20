/**
 * Contact form validation. Pure functions shared by the form controller and its tests;
 * the same limits are mirrored as native constraints in ContactForm.astro for no-JS users.
 */

export type FieldName = 'name' | 'email' | 'project' | 'question';

export interface InquiryInput {
  readonly name: string;
  readonly email: string;
  readonly project: string;
  readonly question: string;
}

export type FieldErrors = Partial<Record<FieldName, string>>;

export interface ValidationResult {
  readonly valid: boolean;
  readonly errors: FieldErrors;
}

/** Visual order of the fields; errors are reported (and focused) in this order. */
export const FIELD_ORDER: readonly FieldName[] = ['name', 'email', 'project', 'question'];

export const FIELD_LIMITS = {
  name: { min: 2, max: 80 },
  email: { max: 254 },
  project: { max: 120 },
  question: { min: 10, max: 2000 },
} as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value);
}

/** Returns a trimmed copy of the raw form values; anything that is not a string becomes ''. */
export function normalizeInquiry(raw: Readonly<Record<string, unknown>>): InquiryInput {
  const read = (field: FieldName): string => {
    const value = raw[field];
    return typeof value === 'string' ? value.trim() : '';
  };
  return {
    name: read('name'),
    email: read('email'),
    project: read('project'),
    question: read('question'),
  };
}

function validateName(value: string): string | null {
  if (value.length === 0) return 'Enter your name.';
  if (value.length < FIELD_LIMITS.name.min) return 'Name needs at least 2 characters.';
  if (value.length > FIELD_LIMITS.name.max) return 'Name can’t exceed 80 characters.';
  return null;
}

function validateEmail(value: string): string | null {
  if (value.length === 0) return 'Enter your email address.';
  if (value.length > FIELD_LIMITS.email.max) return 'Email can’t exceed 254 characters.';
  if (!isValidEmail(value)) return 'Enter an email address like you@company.com.';
  return null;
}

function validateProject(value: string): string | null {
  return value.length > FIELD_LIMITS.project.max ? 'Keep this under 120 characters.' : null;
}

function validateQuestion(value: string): string | null {
  if (value.length === 0) return 'Write your question.';
  if (value.length < FIELD_LIMITS.question.min) {
    return 'Add a little more detail (at least 10 characters).';
  }
  if (value.length > FIELD_LIMITS.question.max) return 'Keep your question under 2000 characters.';
  return null;
}

const VALIDATORS: Readonly<Record<FieldName, (value: string) => string | null>> = {
  name: validateName,
  email: validateEmail,
  project: validateProject,
  question: validateQuestion,
};

/** Validates one field; surrounding whitespace is ignored. Returns the message or null. */
export function validateField(field: FieldName, value: string): string | null {
  return VALIDATORS[field](value.trim());
}

export function validateInquiry(input: InquiryInput): ValidationResult {
  const errors = FIELD_ORDER.reduce<FieldErrors>((found, field) => {
    const message = validateField(field, input[field]);
    return message === null ? found : { ...found, [field]: message };
  }, {});
  return { valid: Object.keys(errors).length === 0, errors };
}
