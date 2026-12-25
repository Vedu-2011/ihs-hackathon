// The database's own error repeats the whole command, guest names and PIN hashes included.
// If the database's answer can't be read, the error repeats the start of that answer instead.
// Use this for every error that goes to the server log.
export function withoutCommand(error: unknown): string {
  const text = error instanceof Error ? (error.stack ?? error.message) : String(error);
  return text.replace(/(?:, command was|(?<=Unable to parse response body)): [\s\S]*?(?=\n\s+at |$)/, "");
}
