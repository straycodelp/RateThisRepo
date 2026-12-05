/**
 * Whether an Escape key press should close the panel: when the focus is inside the
 * panel, or on nothing in particular. While a field or dialog of the page has the
 * focus, Escape belongs to the page (GitHub closes its own menus and dialogs with it).
 * @param event The keydown event, as received on the document
 * @param panelHost The panel's shadow host
 */
export function closesPanel(event: KeyboardEvent, panelHost: Element): boolean {
  if (event.key !== 'Escape' || event.defaultPrevented) return false;
  if (event.composedPath().includes(panelHost)) return true;
  const active = document.activeElement;
  return active === null || active === document.body;
}
