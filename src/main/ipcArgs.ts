import { ValidationError } from '../domain/errors';

const MAX_ARGS = 8;
const MAX_TEXT = 100_000;
const MAX_DEPTH = 6;

/**
 * Which argument positions must be a record id (a positive whole number), per allowlisted method. Services still validate their own input;
 * this is a second, central wall (ticket #76). Keep in step with ipcAllowlist.ts (tests/ipcArgs.test.ts checks it).
 */
export const ID_ARGS: Readonly<Record<string, readonly number[]>> = {
  'CustomerService.update': [0], 'CustomerService.deactivate': [0], 'CustomerService.reactivate': [0], 'CustomerService.history': [0],
  'ProductService.update': [0], 'ProductService.deactivate': [0], 'ProductService.reactivate': [0], 'ProductService.getMaterials': [0], 'ProductService.setMaterials': [0],
  'MaterialService.update': [0], 'MaterialService.deactivate': [0], 'MaterialService.reactivate': [0],
  'QuoteService.updateDraft': [0], 'QuoteService.issue': [0], 'QuoteService.changeStatus': [0], 'QuoteService.get': [0],
  'InvoiceService.convertFromQuote': [0], 'InvoiceService.get': [0], 'InvoiceService.changeStatus': [0], 'InvoiceService.recordPayment': [0],
};

/**
 * Checks that one value is plain data: text, a finite number, true/false, null, or a plain object/array that is not too deep.
 * @param v the value
 * @param depth how deep we are (callers leave this out)
 * @returns true when the value is acceptable
 */
function plain(v: unknown, depth = 0): boolean {
  if (v === null || typeof v === 'boolean') return true;
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v === 'string') return v.length <= MAX_TEXT;
  if (v === undefined) return true;
  if (typeof v !== 'object' || depth >= MAX_DEPTH) return false;
  if (Array.isArray(v)) return v.every(x => plain(x, depth + 1));
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) return false;
  return Object.values(v as Record<string, unknown>).every(x => plain(x, depth + 1));
}

/**
 * Central argument check run by the IPC router before any service method.
 * @param service the service name
 * @param method the method name
 * @param args the arguments sent by the screen
 * @throws ValidationError("Bad request.") when there are too many arguments, a value is not plain data, or an id is not a positive whole number
 */
export function checkArgs(service: string, method: string, args: readonly unknown[]): void {
  if (args.length > MAX_ARGS || !args.every(a => plain(a))) throw new ValidationError('Bad request.');
  for (const i of ID_ARGS[`${service}.${method}`] ?? []) {
    const id = args[i];
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) throw new ValidationError('Bad request.');
  }
}
