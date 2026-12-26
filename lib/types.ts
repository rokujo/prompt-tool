export type SubjectTab = "writing" | "free" | "history" | "biology";

export type WritingDifficulty = "easy" | "medium" | "hard";

export type WritingQuestion = {
  id: string;
  source: string;
  difficulty: string;
  type?: "full" | "underline";
  japanese: string | null;
  context?: string | null;
  underline?: string | null;
  model_answers: string[];
  reference_answers?: { source: string; answer: string }[];
  tags: string[];
};

export type HistoryRubricItem = {
  id: string;
  points: number;
  criteria?: string;
  description?: string;
  check_method?: string;
};

export type HistoryProblem = {
  id: string;
  subject: "world_history" | "japanese_history";
  chapter: { number: number; title: string };
  theme: string;
  type?: string;
  char_limit: number;
  has_source?: boolean;
  source_text?: string | null;
  question: string;
  required_keywords: string[];
  model_answer: string;
  model_answer_chars?: number;
  max_score: number;
  rubric: HistoryRubricItem[];
};

export type ConfidenceLevel = "" | "◎自信あり" | "△微妙" | "×勘";
