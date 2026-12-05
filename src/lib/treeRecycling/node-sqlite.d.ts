// The part of Node's built-in SQLite module that orderLock.test.ts uses. The
// installed Node type definitions are older than the module.
declare module "node:sqlite" {
  export class DatabaseSync {
    constructor(path: string);
    prepare(sql: string): {
      run(...params: unknown[]): { changes: number | bigint };
      all(...params: unknown[]): Record<string, unknown>[];
    };
  }
}
