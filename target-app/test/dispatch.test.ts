import { describe, expect, it } from 'vitest';
import {
  canDispatch, dispatchLabel, estimateFeeCents, normalizeTrackingCode, parcelCapacity,
} from '../src/dispatch.js';

describe('warehouse dispatch', () => {
  it('prices a whole-kilogram parcel by zone', () => {
    expect(estimateFeeCents({ weightKg: 2, zone: 'regional' })).toBe(1050);
  });

  it('can dispatch before the cutoff hour', () => {
    expect(canDispatch(15, 16)).toBe(true);
  });

  it('normalizes a tracking code from a label', () => {
    expect(normalizeTrackingCode('  bx-309  ')).toBe('BX-309');
  });

  it('labels priority and standard parcels', () => {
    expect(dispatchLabel(true)).toBe('Priority dispatch');
    expect(dispatchLabel(false)).toBe('Standard dispatch');
  });

  it('reports available capacity', () => {
    expect(parcelCapacity(10, 7)).toBe(3);
  });
});
