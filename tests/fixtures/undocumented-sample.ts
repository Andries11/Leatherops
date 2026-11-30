// Used only by tests/docComments.test.ts to prove the documentation checker can fail. Never imported by the app.
export class Sample {
  /** Adds one to a number. */
  add(amount: number): number { return amount + 1; }

  /**
   * Has a comment but forgets the inputs and the output.
   */
  scale(amount: number, factor: number): number { return amount * factor; }

  /** Says hello. */
  greet(name: string) { return `hello ${name}`; }

  /** Runs something in a wrapper (a generic method: the checker must not skip it). */
  wrap<T>(fn: () => T): T { return fn(); }
}
