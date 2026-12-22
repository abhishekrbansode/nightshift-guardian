const dispatch = 'src/dispatch.ts';
const suite = 'test/dispatch.test.ts';

export interface Recipe {
  id: string;
  title: string;
  file: string;
  before: string;
  after: string;
  rules?: readonly string[];
}

function recipe(id: string, title: string, file: string, before: string, after: string, ...rules: string[]): Recipe {
  return { id, title, file, before, after, rules };
}

export const recipes = [
  recipe('fractional-weight', 'Bill each started kilogram', dispatch, 'Math.floor(parcel.weightKg)', 'Math.ceil(parcel.weightKg)'),
  recipe('cutoff-boundary', 'Defer parcels at the exact cutoff', dispatch, 'hour <= cutoffHour', 'hour < cutoffHour'),
  recipe('tracking-trim', 'Remove redundant trimming of tracking labels', dispatch, 'code.trim().trim()', 'code.trim()'),
  recipe('label-branch', 'Simplify the priority-label branch', dispatch,
    "if (express === true) {\n    return 'Priority dispatch';\n  } else {\n    return 'Standard dispatch';\n  }",
    "return express ? 'Priority dispatch' : 'Standard dispatch';", 'S1125'),
  recipe('unused-reservation', 'Remove unused capacity reservation', dispatch,
    '  const reserved = loaded * 0.05;\n', '', 'S1854', 'S1481'),
  recipe('overcapacity-test', 'Cover capacity when the warehouse is overloaded', suite,
    '    expect(parcelCapacity(10, 7)).toBe(3);',
    '    expect(parcelCapacity(10, 7)).toBe(3);\n    expect(parcelCapacity(10, 13)).toBe(0);'),
];

export function hasFinding(source: string, entry: Recipe): boolean {
  return source.split(entry.before).length === 2 &&
    !(entry.after.includes(entry.before) && source.includes(entry.after));
}
