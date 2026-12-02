// Prisma's `contains` builds a SQL LIKE pattern but does not escape `%` and `_`, so a search for
// "%" would match everything. Put a backslash (the default LIKE escape character in MariaDB and
// MySQL) in front of `\`, `%` and `_` so they are matched as plain text.
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}
