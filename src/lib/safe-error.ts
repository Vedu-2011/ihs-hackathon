// The database's own error repeats the whole command, guest names and PIN hashes included.
// Use this for every error that goes to the server log.
export function withoutCommand(error: unknown): string {
  const text = error instanceof Error ? (error.stack ?? error.message) : String(error);
  return text.replace(/, command was: [\s\S]*?(?=\n\s+at |$)/, "");
}
