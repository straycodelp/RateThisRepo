import { type AnalysisResult } from './analysis.interface';

export type StateEventHandler<T = unknown> = (data?: T) => void;

export type StateEventMap = {
  'analysis:completed': AnalysisResult;
  'analysis:error': Error;
  'analysis:started': void;
  'options:changed': Record<string, unknown>;
  'panel:visibility-changed': boolean;
};

export type StateEventType = keyof StateEventMap;
