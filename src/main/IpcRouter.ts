import { Logger } from '../infra/Logger';
import { NotFoundError, ValidationError } from '../domain/errors';
import type { IpcResult } from '../shared/ipc';

/**
 * Dispatches renderer calls to whitelisted service methods. Pure TypeScript (no Electron import)
 * so it is unit-tested. Unexpected errors are logged with their stack and replaced by a safe message (spec §8).
 */
export class IpcRouter {
  constructor(private readonly services: Record<string, object>, private readonly logger: Logger) {}

  async dispatch(serviceName: unknown, method: unknown, args: unknown): Promise<IpcResult> {
    try {
      if (typeof serviceName !== 'string' || typeof method !== 'string' || !Array.isArray(args)) throw new ValidationError('Bad request.');
      const service = Object.prototype.hasOwnProperty.call(this.services, serviceName) ? this.services[serviceName] as Record<string, unknown> : null;
      const isPublic = service && !method.startsWith('_') && method !== 'constructor' && typeof Object.getPrototypeOf(service)[method] === 'function';
      if (!service || !isPublic) throw new ValidationError('Unknown operation.');
      const value = await (service[method] as (...a: unknown[]) => unknown).apply(service, args);
      return { ok: true, value: value === undefined ? null : value };
    } catch (e) {
      return this.fail(e, `${String(serviceName)}.${String(method)}`);
    }
  }

  fail(e: unknown, where: string): IpcResult {
    if (e instanceof ValidationError || e instanceof NotFoundError) return { ok: false, message: e.message };
    this.logger.error(`unexpected error in ${where}`, e);
    return { ok: false, message: 'Something went wrong. Your data is safe. Details were written to the log file.' };
  }
}
