export type PersonId = string;
export type Points = Record<PersonId, number>;

export interface Person { name: string; daily: number[] /* index 0 = Sunday */; weekly: number }
export interface Settings { weekStartDay: number /* 0 = Sunday */ }

export interface Recipe {
  title: string;
  sourceUrl?: string;
  servings: number;      // what the source says
  cookPortions: number;  // what we usually cook
  eatPortions: number;   // eaten at the first meal
  effort: number;
  effortBy: Points;      // per-person overrides
  keepDays?: number;     // cook within this many days of shopping
  leftoverDays: number;
  minutes?: number;
  tags: string[];
  ingredients: string[]; // one line each, as written
  steps: string[];
  notes: string;
}

export type Slot = 'lunch' | 'dinner';
export type MealKind = 'cook' | 'leftover' | 'out' | 'order' | 'other';

export interface Meal {
  date: string; slot: Slot; kind: MealKind;
  recipeId?: string; sourceId?: string; title?: string;
  portionsCooked: number; portionsEaten: number;
  cooks: PersonId[];
  energy: Points; // snapshot, so editing a recipe leaves past weeks alone
}

export interface Activity {
  title: string; date: string; repeatWeekly: boolean; until?: string; skip: string[];
  time?: string; energy: Points; // the people involved are the keys
}

export interface Task { title: string; perWeek: number; energy: Points }
export interface Placement { taskId: string; date: string; title: string; energy: Points }
export interface Block { date: string; part: 'evening' | 'day'; who: PersonId[]; reason: string }
export interface Tick { week: string; key: string; amounts: Record<string, number>; on: boolean }
export interface Extra { week: string; text: string; done: boolean }

export interface TypeMap {
  person: Person; settings: Settings; recipe: Recipe; meal: Meal; activity: Activity;
  task: Task; placement: Placement; block: Block; tick: Tick; extra: Extra;
}
export type RecordType = keyof TypeMap;

export interface Rec<T extends RecordType = RecordType> {
  id: string; type: T; data: TypeMap[T]; version: number; deleted: boolean; seq: number;
}
export type Item<T extends RecordType> = TypeMap[T] & { id: string };
