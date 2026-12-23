/** The last error, kept only while the app is open, so a problem report can include it. */
let last: string | null = null;

export function noteError(e: unknown): void {
  const name = e instanceof Error ? e.name : 'Error';
  const message = e instanceof Error ? e.message : String(e);
  last = `${name}: ${message}`.slice(0, 200);
}

export const lastError = (): string | null => last;
