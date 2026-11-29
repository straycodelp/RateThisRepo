import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { type ContentScriptContext } from 'wxt/utils/content-script-context';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';

// tests/unit/ui/components/ToggleButton.test.ts
import { ToggleButton } from '@/ui/components/ToggleButton';
import { BUTTON_CLASSES } from '@/ui/styles/button-animations';

import { getPrivateMember } from '../../utils/test-utils';

vi.mock('@/utils/debug', () => ({
  debugLog: vi.fn(),
  errorLog: vi.fn(),
  logPerformance: vi.fn(),
  logUIState: vi.fn(),
}));

const mockShadowUi = vi.hoisted(() => ({
  mount: vi.fn(),
  remove: vi.fn(),
}));

// Run onMount against real jsdom elements so we test the actual DOM structure
const mountTarget = vi.hoisted(() => ({
  container: null as HTMLElement | null,
  host: null as HTMLElement | null,
}));

vi.mock('wxt/utils/content-script-ui/shadow-root', () => ({
  createShadowRootUi: vi.fn(
    async (
      _ctx: unknown,
      options: { onMount: (c: HTMLElement, s: unknown, h: HTMLElement) => unknown }
    ) => {
      mountTarget.container = document.createElement('div');
      mountTarget.host = document.createElement('div');
      options.onMount(mountTarget.container, {}, mountTarget.host);
      return mockShadowUi;
    }
  ),
}));

const mockContext = {
  addEventListener: vi.fn(),
  isInvalid: false,
  isValid: true,
} as unknown as ContentScriptContext;

describe('ToggleButton', () => {
  let toggleButton: ToggleButton;
  let toggleCallback: Mock<() => void>;

  // The default test environment is node: provide a real DOM for this suite only
  beforeAll(() => {
    const { window } = new JSDOM('<!doctype html><html><body></body></html>');
    vi.stubGlobal('document', window.document);
    vi.stubGlobal('WheelEvent', window.WheelEvent);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mountTarget.container = null;
    mountTarget.host = null;
    toggleCallback = vi.fn<() => void>();
    toggleButton = new ToggleButton(toggleCallback, mockContext);
  });

  const getButton = (): HTMLButtonElement => {
    const button = mountTarget.container?.querySelector('button');
    if (!button) throw new Error('Button not rendered');
    return button;
  };

  it('should instantiate correctly', () => {
    expect(toggleButton).toBeDefined();
    expect(createShadowRootUi).not.toHaveBeenCalled();
  });

  it('should create button elements on initialization', async () => {
    await toggleButton.initialize();

    expect(createShadowRootUi).toHaveBeenCalledTimes(1);

    const button = getButton();
    expect(button.getAttribute('aria-label')).toBe('Analyze Repository');
    // The button is the logo mark
    expect(button.querySelector('svg')).not.toBeNull();
    expect(button.querySelector('svg > rect')?.getAttribute('fill')).toBe('#FFD400');
    expect(button.classList.contains(BUTTON_CLASSES.DEFAULT)).toBe(true);

    const buttonContainer = button.parentElement;
    expect(buttonContainer?.classList.contains(BUTTON_CLASSES.CONTAINER)).toBe(true);
    expect(buttonContainer?.querySelector(`.${BUTTON_CLASSES.TOOLTIP}`)?.textContent).toBe(
      'Analyze Repository'
    );

    expect(mountTarget.container?.classList.contains(BUTTON_CLASSES.COMPONENT)).toBe(true);
    // Positioned by the :host([data-rtr-ui='button']) stylesheet rule
    expect(mountTarget.host?.dataset.rtrUi).toBe('button');
  });

  it('should prevent page scroll when using the wheel over the button', async () => {
    await toggleButton.initialize();

    const wheel = new WheelEvent('wheel', { bubbles: true, cancelable: true });
    getButton().parentElement?.dispatchEvent(wheel);

    expect(wheel.defaultPrevented).toBe(true);
  });

  it('should call toggle callback when clicked', async () => {
    await toggleButton.initialize();
    getButton().click();
    expect(toggleCallback).toHaveBeenCalledTimes(1);
  });

  it('should mount button to the DOM, initializing if needed', async () => {
    await toggleButton.mount();
    expect(createShadowRootUi).toHaveBeenCalledTimes(1);
    expect(mockShadowUi.mount).toHaveBeenCalled();
  });

  it('should remove button from the DOM', async () => {
    await toggleButton.initialize();
    toggleButton.remove();

    expect(mockShadowUi.remove).toHaveBeenCalled();
    expect(getPrivateMember(toggleButton, 'ui')).toBeNull();
  });

  it('should set active state correctly', async () => {
    await toggleButton.initialize();
    const button = getButton();

    toggleButton.setActive(true);
    expect(button.classList.contains(BUTTON_CLASSES.ACTIVE)).toBe(true);
    expect(button.classList.contains(BUTTON_CLASSES.DEFAULT)).toBe(false);
    // Open panel: the mark is shown inverted (dark tile)
    expect(button.querySelector('svg > rect')?.getAttribute('fill')).toBe('#1F2328');

    toggleButton.setActive(false);
    expect(button.classList.contains(BUTTON_CLASSES.ACTIVE)).toBe(false);
    expect(button.classList.contains(BUTTON_CLASSES.DEFAULT)).toBe(true);
    expect(button.querySelector('svg > rect')?.getAttribute('fill')).toBe('#FFD400');
  });
});
