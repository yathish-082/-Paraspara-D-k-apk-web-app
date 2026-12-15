/** Minimal, dependency-free type shims for the two extraction packages. */
declare module "pdf-parse/lib/pdf-parse.js" {
  const parse: (buffer: Buffer) => Promise<{ text: string; numpages: number }>;
  export default parse;
}
declare module "mammoth" {
  export function extractRawText(input: { buffer: Buffer }): Promise<{ value: string; messages: unknown[] }>;
}
declare module "node:sqlite" {
  export class DatabaseSync {
    constructor(path: string, options?: { open?: boolean });
    exec(sql: string): void;
    prepare(sql: string): {
      all(...params: any[]): unknown[];
      get(...params: any[]): unknown;
      run(...params: any[]): { changes: number; lastInsertRowid: number | bigint };
    };
    close(): void;
  }
}
