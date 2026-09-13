export type Outcome = '' | 'better' | 'same' | 'worse' | 'unsure';

export type ReflectionInput = {
  situation?: string;
  coping_action?: string;
  outcome?: Outcome;
};

export type Reflection = {
  record_count: number;
  annotated_count: number;
  period_start: string | null;
  period_end: string;
  situations: { label: string; count: number; dates: string[] }[];
  actions: {
    label: string; count: number; better_count: number; same_count: number;
    worse_count: number; unsure_count: number; rated_count: number;
    unrated_count: number; dates: string[];
  }[];
  prompt: string;
  limitation: string;
};

export const outcomeLabels: Record<Outcome, string> = {
  '': '아직 남기지 않음', better: '나아졌어요', same: '비슷해요',
  worse: '더 힘들었어요', unsure: '잘 모르겠어요',
};
