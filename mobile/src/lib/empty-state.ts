// Logic of the EmptyState component (components/ui/States.tsx), kept apart so Jest can test it.

// The button shows only when it has both a label and something to do.
export function hasEmptyAction(
  actionLabel: string | undefined,
  onAction: (() => void) | undefined,
): boolean {
  return actionLabel !== undefined && actionLabel.trim() !== '' && onAction !== undefined;
}

// The buttons of the empty state, in order: the main action ("secondary" button), then the quieter
// second way out ("ghost" button). Each shows only with both its label and its action.
export type EmptyButton = { label: string; onPress: () => void; variant: 'secondary' | 'ghost' };

export function emptyStateButtons(props: {
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}): EmptyButton[] {
  const buttons: EmptyButton[] = [];
  if (hasEmptyAction(props.actionLabel, props.onAction) && props.actionLabel && props.onAction) {
    buttons.push({ label: props.actionLabel, onPress: props.onAction, variant: 'secondary' });
  }
  const { secondaryActionLabel: label, onSecondaryAction: onPress } = props;
  if (hasEmptyAction(label, onPress) && label && onPress) {
    buttons.push({ label, onPress, variant: 'ghost' });
  }
  return buttons;
}

// What a screen reader reads for the whole block: the title, then the message when there is one.
export function emptyStateLabel(title: string, message?: string): string {
  const text = message?.trim();
  return text ? `${title}. ${text}` : title;
}
