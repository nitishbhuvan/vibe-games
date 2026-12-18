// Window-level shortcuts should never consume text entry or browser commands.
export function ignoreShortcut(event: KeyboardEvent) {
  const target = event.target;
  return event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey ||
    (target instanceof HTMLElement && (
      target.isContentEditable || !!target.closest('input, textarea, select, [role="textbox"], aside, header') ||
      ([' ', 'Enter'].includes(event.key) && !!target.closest('button, a'))
    ));
}
