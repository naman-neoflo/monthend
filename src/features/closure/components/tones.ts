import type { TagVariant } from '@neofloai/atoms';
import { surface, text } from '@neofloai/atoms/tokens';

import { modeColor } from '@/shared/lib/modeColor';

import type { HandoffState } from '../model/handoff';
import type { RecStatus, TaskStatus } from '../model/status';
import type { StepStatus } from '../model/types';

/** Ink for a figure that carries a meaning. */
export const TONE_SX = {
  error: { color: modeColor(text.error[3]) },
  warning: { color: modeColor(text.orange[3]) },
  success: { color: modeColor(text.success[3]) },
  info: { color: modeColor(text.information[3]) },
} as const;

export type Tone = keyof typeof TONE_SX;

export const STEP_TAG: Record<StepStatus, TagVariant> = {
  complete: 'success',
  in_progress: 'information',
  na: 'secondary',
  not_started: 'secondary',
};

export const TASK_TAG: Record<TaskStatus, TagVariant> = {
  complete: 'success',
  in_progress: 'information',
  not_started: 'secondary',
};

export const REC_TAG: Record<RecStatus, TagVariant> = {
  reconciled: 'success',
  difference: 'orange',
  awaiting_review: 'warning',
  preparing: 'information',
  not_started: 'secondary',
};

/** A whole block that acts as one button: pointer, hover wash and a focus ring. */
export const CLICKABLE_SX = {
  cursor: 'pointer',
  '&:hover': { bgcolor: modeColor(surface.layers.card2) },
  '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
} as const;

export const HANDOFF_TAG: Record<HandoffState, TagVariant> = {
  done: 'success',
  ready: 'primary',
  in_progress: 'information',
  started_early: 'warning',
  waiting: 'secondary',
};
