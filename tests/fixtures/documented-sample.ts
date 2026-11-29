// Used only by tests/docComments.test.ts to prove the documentation checker does NOT complain about fully documented code. Never imported by the app.
/** A fully documented class used to prove the checker stays quiet. */
export class Documented {
  /**
   * A parameter whose default value is an arrow function with an object literal inside, as in PreviewFolder.
   * @param dir a folder
   * @param remove how one entry is deleted
   */
  constructor(private readonly dir: string = 'x', private readonly remove: (path: string) => void = p => String(p ?? { recursive: true, force: true })) {}

  /**
   * Takes a callback type with an arrow in it.
   * @param fn the callback
   * @returns the callback's result
   */
  run(fn: () => number): number { this.remove(this.dir); return fn(); }
}
