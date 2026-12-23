/** The newest errors, kept only while the app is open, so a report can include them. */
const recent: string[] = [];

/** Remember that something failed quietly. `where` says which part of the app it was. */
export function noteError(e: unknown, where = ''): void {
  const name = e instanceof Error ? e.name : 'Error';
  const message = e instanceof Error ? e.message : String(e);
  recent.push(`${where ? `${where}: ` : ''}${name}: ${message}`.slice(0, 240));
  if (recent.length > 8) recent.shift();
}

export const lastError = (): string | null => recent[recent.length - 1] ?? null;
export const recentErrors = (): string[] => [...recent];
