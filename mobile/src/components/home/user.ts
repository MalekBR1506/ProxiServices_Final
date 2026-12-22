import type { User } from '@/lib/session';

// The first name of the logged-in user, for the greeting of the home screen: the first word of their
// name. Empty when nobody is logged in or the name is empty (the screen then greets without a name).
export function firstNameOf(user: Pick<User, 'name'> | null): string {
  return user?.name.trim().split(/\s+/)[0] ?? '';
}

// "Bonjour Rania", or just "Bonjour" when there is no name.
export function greetingText(greeting: string, firstName: string): string {
  return firstName === '' ? greeting : `${greeting} ${firstName}`;
}
