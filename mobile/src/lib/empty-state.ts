// Logic of the EmptyState component (components/ui/States.tsx), kept apart so Jest can test it.

// The button shows only when it has both a label and something to do.
export function hasEmptyAction(
  actionLabel: string | undefined,
  onAction: (() => void) | undefined,
): boolean {
  return actionLabel !== undefined && actionLabel.trim() !== '' && onAction !== undefined;
}

// What a screen reader reads for the whole block: the title, then the message when there is one.
export function emptyStateLabel(title: string, message?: string): string {
  const text = message?.trim();
  return text ? `${title}. ${text}` : title;
}
