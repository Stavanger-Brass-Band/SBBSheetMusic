/**
 * The name with its first letter in upper case, for a name that starts a
 * menu entry — "Kvintol (5)", "Åttendeler" — but is written in lower case in
 * running text.
 */
export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
