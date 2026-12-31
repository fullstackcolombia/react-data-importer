/** Default English texts of the issues; inject another provider to translate them (RD-07). */
import type { FieldType, IssueCode } from '../types';

export interface IssueParams {
  /** Label of the field. */
  field: string;
  type?: FieldType;
  value?: string;
  min?: number;
  max?: number;
  /** `min` and `max` refer to the number of characters. */
  length?: boolean;
  /** Text returned by the application's `validate`. */
  detail?: string;
}

export type MessageProvider = (code: IssueCode, params: IssueParams) => string;

const TYPE_NAMES: Record<FieldType, string> = {
  text: 'text',
  number: 'a number',
  integer: 'a whole number',
  boolean: 'yes or no',
  date: 'a valid date',
  email: 'a valid email address',
  select: 'one of the options',
};

export const defaultMessage: MessageProvider = (code, params) => {
  const { field, type = 'text', min, max, length, detail } = params;
  const unit = length ? ' characters' : '';
  switch (code) {
    case 'required':
      return `${field} is required.`;
    case 'type':
      return `${field} must be ${TYPE_NAMES[type]}.`;
    case 'min':
      return `${field} must be at least ${min}${unit}.`;
    case 'max':
      return `${field} must be at most ${max}${unit}.`;
    case 'pattern':
      return `${field} does not have the expected format.`;
    case 'option':
      return `${field} is not one of the options.`;
    case 'unique':
      return `${field} is repeated.`;
    default:
      return detail ?? `${field} could not be checked.`;
  }
};
