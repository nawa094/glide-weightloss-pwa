export type ISODate = string; // 'YYYY-MM-DD'
export type Sex = 'male' | 'female';
export const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const;
export type Meal = (typeof MEALS)[number];

export interface Profile {
  name: string;
  sex: Sex;
  birthYear: number | '';
  heightCm: number | '';
  startWeight: number | '';
  goalLossKg: number;
  startDate: ISODate;
  goalDate: ISODate;
  activity: number;
  stepGoal: number;
}

export interface WeighIn { date: ISODate; kg: number; waist?: number | null }

export interface FoodEntry {
  id: string;
  date: ISODate;
  time: string;
  meal: Meal;
  name: string;
  brand: string;
  barcode: string;
  qty: string;
  kcal: number | null;
}

export interface Reminders {
  weigh: { on: boolean; time: string };
  water: { on: boolean; every: number; from: string; to: string };
  fast: { on: boolean; start: string; end: string };
}

export interface State {
  profile: Profile;
  profileHistory: { date: ISODate; change: string }[];
  weights: WeighIn[];
  foods: FoodEntry[];
  steps: Record<ISODate, number>;
  reminders: Reminders;
  fired: Record<string, string>;
}

export interface TrendPoint { date: ISODate; kg: number; trend: number }

/** A food product as returned by Open Food Facts, normalised. */
export interface Product { name: string; brand: string; barcode: string; kcal100: number | null; serving: number | null }
