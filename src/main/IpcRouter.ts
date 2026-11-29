import { Logger } from '../infra/Logger';
import { NotFoundError, ValidationError } from '../domain/errors';
import type { IpcResult } from '../shared/ipc';
import { checkArgs } from './ipcArgs';

const SLOW_CALL_MS = 500;

/**
 * Dispatches renderer calls to service methods that are EXPLICITLY allowlisted (see ipcAllowlist.ts); renderer-supplied
 * names are never resolved through the prototype chain. Pure TypeScript (no Electron import) so it is unit-tested. Unexpected errors are logged with their stack and replaced by a safe message (spec §8).
 */
export class IpcRouter {
  constructor(
    private readonly services: Record<string, object>,
    private readonly allowlist: Readonly<Record<string, readonly string[]>>,
    private readonly logger: Logger,
  ) {}

  async dispatch(serviceName: unknown, method: unknown, args: unknown): Promise<IpcResult> {
    try {
      if (typeof serviceName !== 'string' || typeof method !== 'string' || !Array.isArray(args)) throw new ValidationError('Bad request.');
      const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
      const service = has(this.allowlist, serviceName) && this.allowlist[serviceName].includes(method) && has(this.services, serviceName) ? this.services[serviceName] : null;
      const fn = service ? IpcRouter.classMethod(service, method) : null;
      if (!service || !fn) throw new ValidationError('Unknown operation.');
      checkArgs(serviceName, method, args);            // #76: central wall before any service runs
      const started = Date.now();
      const value = await fn.apply(service, args);
      const took = Date.now() - started;
      if (took > SLOW_CALL_MS) this.logger.warn('slow call', { call: `${serviceName}.${method}`, ms: took });   // #97: names and timings only, never arguments
      return { ok: true, value: value === undefined ? null : value };
    } catch (e) {
      return this.fail(e, `${String(serviceName)}.${String(method)}`);
    }
  }

  /**
   * Finds `method` as a plain method defined by the service's CLASS (its prototype chain below Object.prototype).
   * Refused: accessors (a getter is never executed, not even to check its type), instance properties that would
   * shadow the class method, and anything that only exists on Object.prototype. Own properties cannot be required,
   * because every class method lives on the prototype, not on the instance.
   */
  private static classMethod(service: object, method: string): ((...a: unknown[]) => unknown) | null {
    if (method === 'constructor' || Object.prototype.hasOwnProperty.call(service, method)) return null;
    for (let proto = Object.getPrototypeOf(service); proto && proto !== Object.prototype; proto = Object.getPrototypeOf(proto)) {
      const d = Object.getOwnPropertyDescriptor(proto, method);
      if (d) return 'value' in d && typeof d.value === 'function' ? d.value : null;
    }
    return null;
  }

  fail(e: unknown, where: string): IpcResult {
    if (e instanceof ValidationError || e instanceof NotFoundError) return { ok: false, message: e.message };
    this.logger.error(`unexpected error in ${where}`, e);
    return { ok: false, message: 'Something went wrong. Your data is safe. Details were written to the log file.' };
  }
}
