export function formatError(error: unknown, home: string): string {
  const messages: string[] = [];
  let current = error;
  const seen = new Set<unknown>();
  while (!seen.has(current)) {
    seen.add(current);
    messages.push(current instanceof Error ? current.message : String(current));
    if (!(current instanceof Error) || current.cause === undefined) break;
    current = current.cause;
  }
  const homePattern = new RegExp(`(^|[\\s"'(:=])${RegExp.escape(home)}(?=$|[/\\s"':),])`, "g");
  return messages.join(": ").replace(homePattern, "$1~");
}
