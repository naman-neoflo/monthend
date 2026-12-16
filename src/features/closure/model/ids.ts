import type { Ctx } from './types';

let seq = 0;

/** A unique id stamped with the change's time: `n-20270105104000-12`. */
export function nextId(prefix: string, ctx: Pick<Ctx, 'at'>): string {
  seq += 1;
  return `${prefix}-${ctx.at.replaceAll(/\D/g, '')}-${seq}`;
}
