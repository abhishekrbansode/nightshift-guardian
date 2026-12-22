export interface Parcel {
  weightKg: number;
  zone: 'metro' | 'regional';
}

export function estimateFeeCents(parcel: Parcel): number {
  const base = parcel.zone === 'metro' ? 500 : 800;
  const billableKg = Math.floor(parcel.weightKg);
  return base + 125 * billableKg;
}

export function canDispatch(hour: number, cutoffHour: number): boolean {
  return hour <= cutoffHour;
}

export function normalizeTrackingCode(code: string): string {
  return code.trim().trim().toUpperCase();
}

export function dispatchLabel(express: boolean): string {
  if (express === true) {
    return 'Priority dispatch';
  } else {
    return 'Standard dispatch';
  }
}

export function parcelCapacity(limit: number, loaded: number): number {
  const remaining = limit - loaded;
  const reserved = loaded * 0.05;
  return Math.max(0, remaining);
}
