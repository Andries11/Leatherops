// Ticket #119 (PR #113 review): negative tests for EVERY renderer-facing service, not a hand-picked few. Requirements:
//   N1 For every service the router exposes, EVERY other property name it has (instance fields, inherited methods, Object.prototype names, private helpers,
//      getters) is refused with "Unknown operation." and nothing runs.
//   N2 Every allowlisted name is a real plain method on its service class (no stale entry, no accessor, no instance-shadowed method).
//   N3 A service that is not in the allowlist at all is refused, even if the container holds it.
import { describe, it, expect, vi } from 'vitest';
import { Logger } from '../src/infra/Logger';
import { IpcRouter } from '../src/main/IpcRouter';
import { IPC_ALLOWLIST } from '../src/main/ipcAllowlist';
import { memoryApp } from './helpers';

const names = (o: object): string[] => {
  const out = new Set<string>(['constructor', '__proto__', 'prototype', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', '__defineGetter__', 'toJSON']);
  for (let p: object | null = o; p; p = Object.getPrototypeOf(p)) for (const n of Object.getOwnPropertyNames(p)) out.add(n);
  return [...out];
};

describe('every service the router exposes', () => {
  const app = memoryApp();
  const router = new IpcRouter(app.ipcServices, IPC_ALLOWLIST, new Logger(null));
  const services = Object.entries(app.ipcServices);

  it('exposes the services the allowlist names (sanity)', () => {
    expect(services.map(([n]) => n).sort()).toEqual(Object.keys(IPC_ALLOWLIST).sort());
  });

  it.each(services.map(([n, s]) => [n, s] as const))('N1 %s: every non-allowlisted name is refused', async (service, instance) => {
    const allowed = new Set(IPC_ALLOWLIST[service]);
    const refused = names(instance).filter(n => !allowed.has(n));
    expect(refused.length).toBeGreaterThan(5);
    for (const method of refused) {
      const r = await router.dispatch(service, method, []);
      expect(r, `${service}.${method}`).toEqual({ ok: false, message: 'Unknown operation.' });
    }
  });

  it.each(services.map(([n, s]) => [n, s] as const))('N2 %s: every allowlisted name is a plain class method', (service, instance) => {
    for (const m of IPC_ALLOWLIST[service]) {
      expect(Object.prototype.hasOwnProperty.call(instance, m), `${service}.${m} must not be an instance property`).toBe(false);
      let d: PropertyDescriptor | undefined;
      for (let p = Object.getPrototypeOf(instance); p && !d; p = Object.getPrototypeOf(p)) d = Object.getOwnPropertyDescriptor(p, m);
      expect(d && 'value' in d && typeof d.value === 'function', `${service}.${m} must be a method, not an accessor`).toBe(true);
    }
  });

  it('N3 a service missing from the allowlist is refused even if the container has it', async () => {
    const spy = vi.fn();
    const r = await new IpcRouter({ ...app.ipcServices, Secret: { run: spy } }, IPC_ALLOWLIST, new Logger(null)).dispatch('Secret', 'run', []);
    expect(r).toEqual({ ok: false, message: 'Unknown operation.' }); expect(spy).not.toHaveBeenCalled();
  });
});
