import {
  CATEGORY_KEYS,
  type CategoryKey,
  findPresetId,
  MAX_WEIGHT,
  MIN_WEIGHT,
  normalizeWeights,
  type PresetId,
  type ScoreWeights,
  WEIGHT_PRESETS,
  weightShares,
} from '@/utils/score-weights';

const CATEGORY_LABELS: Record<CategoryKey, string> = {
  activity: 'Activity',
  community: 'Community',
  documentation: 'Documentation',
  maintenance: 'Maintenance',
  popularity: 'Popularity',
};

const CUSTOM_PRESET = 'custom';
const CUSTOM_DESCRIPTION = 'Your own combination of weights.';

/**
 * Options-page editor for category weights: a preset selector plus one slider
 * per category, kept in sync with each other.
 */
export class WeightsEditor {
  private descriptionElement: HTMLElement;
  private presetSelect: HTMLSelectElement;
  private shareElements = new Map<CategoryKey, HTMLElement>();
  private sliders = new Map<CategoryKey, HTMLInputElement>();

  constructor(presetSelect: HTMLSelectElement, grid: HTMLElement, descriptionElement: HTMLElement) {
    this.presetSelect = presetSelect;
    this.descriptionElement = descriptionElement;

    this.renderPresetOptions();
    this.renderSliders(grid);

    this.presetSelect.addEventListener('change', () => this.applyPreset());
  }

  /** Current, validated weights */
  public getWeights(): ScoreWeights {
    const raw = Object.fromEntries(
      CATEGORY_KEYS.map(key => [key, Number(this.sliders.get(key)?.value)])
    );
    return normalizeWeights(raw);
  }

  /** Show the given weights in the editor */
  public setWeights(weights: ScoreWeights): void {
    for (const key of CATEGORY_KEYS) {
      const slider = this.sliders.get(key);
      if (slider) slider.value = String(weights[key]);
    }
    this.refresh();
  }

  private applyPreset(): void {
    const id = this.presetSelect.value;
    if (id in WEIGHT_PRESETS) {
      this.setWeights(WEIGHT_PRESETS[id as PresetId].weights);
    }
  }

  /** Update shares, preset selection and description after any change */
  private refresh(): void {
    const weights = this.getWeights();
    const shares = weightShares(weights);

    for (const key of CATEGORY_KEYS) {
      const share = this.shareElements.get(key);
      if (share) share.textContent = `${Math.round(shares[key])}%`;
      this.sliders
        .get(key)
        ?.setAttribute('aria-valuetext', `${weights[key]} (${Math.round(shares[key])}%)`);
    }

    const presetId = findPresetId(weights);
    this.presetSelect.value = presetId;
    this.descriptionElement.textContent =
      presetId === CUSTOM_PRESET ? CUSTOM_DESCRIPTION : WEIGHT_PRESETS[presetId].description;
  }

  private renderPresetOptions(): void {
    const entries: Array<[string, string]> = [
      ...(Object.entries(WEIGHT_PRESETS).map(([id, preset]) => [id, preset.label]) as Array<
        [string, string]
      >),
      [CUSTOM_PRESET, 'Custom'],
    ];

    for (const [value, label] of entries) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      // "Custom" is selected automatically, never picked by hand
      option.disabled = value === CUSTOM_PRESET;
      this.presetSelect.appendChild(option);
    }
  }

  private renderSliders(grid: HTMLElement): void {
    for (const key of CATEGORY_KEYS) {
      const id = `weight-${key}`;

      const label = document.createElement('label');
      label.htmlFor = id;
      label.textContent = CATEGORY_LABELS[key];

      const slider = document.createElement('input');
      slider.type = 'range';
      slider.id = id;
      slider.min = String(MIN_WEIGHT);
      slider.max = String(MAX_WEIGHT);
      slider.step = '1';
      slider.addEventListener('input', () => {
        // At least one category must count, otherwise the score is meaningless
        const allZero = CATEGORY_KEYS.every(k => Number(this.sliders.get(k)?.value) === 0);
        if (allZero) slider.value = '1';
        this.refresh();
      });

      const share = document.createElement('span');
      share.className = 'weight-share';

      grid.append(label, slider, share);
      this.sliders.set(key, slider);
      this.shareElements.set(key, share);
    }
  }
}
