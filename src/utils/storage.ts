// Keep the current tab playable even if browser privacy settings or quotas prevent saving.
const session = new Map<string, string>();

export function isSessionOnly(key: string) {
  return session.has(key);
}

export function readSaved(key: string) {
  if (session.has(key)) return session.get(key);
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSaved(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    session.delete(key);
    return true;
  } catch {
    session.set(key, value);
    return false;
  }
}
