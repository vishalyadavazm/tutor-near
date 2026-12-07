import type { AttemptQuestion } from "./test-attempt";

export type ExamStatus =
  "not_visited" | "not_answered" | "answered" | "review" | "answered_review";
export interface ExamNavigation {
  visited: number[];
  reviewed: number[];
  currentQuestion?: number;
}
export const examStatusLabels: Record<ExamStatus, string> = {
  not_visited: "Not visited",
  not_answered: "Not answered",
  answered: "Answered",
  review: "Marked for review",
  answered_review: "Answered & marked",
};
export function questionStatus(
  question: AttemptQuestion,
  navigation: ExamNavigation,
): ExamStatus {
  if (navigation.reviewed.includes(question.id))
    return question.selected_options.length ? "answered_review" : "review";
  if (question.selected_options.length) return "answered";
  return navigation.visited.includes(question.id)
    ? "not_answered"
    : "not_visited";
}
export function examCounts(
  questions: AttemptQuestion[],
  navigation: ExamNavigation,
): Record<ExamStatus, number> {
  const counts: Record<ExamStatus, number> = {
    not_visited: 0,
    not_answered: 0,
    answered: 0,
    review: 0,
    answered_review: 0,
  };
  questions.forEach((question) => {
    counts[questionStatus(question, navigation)] += 1;
  });
  return counts;
}
export function questionContent(text: string): {
  section: string;
  text: string;
} {
  const match = /^\[([^\]\r\n]{1,100})\]\s*\r?\n/.exec(text);
  return match
    ? {
        section: match[1].trim() || "Questions",
        text: text.slice(match[0].length),
      }
    : { section: "Questions", text };
}
export function examSections(questions: AttemptQuestion[]) {
  const sections: { name: string; indices: number[] }[] = [];
  questions.forEach((question, index) => {
    const name = questionContent(question.text).section;
    let section = sections.find((item) => item.name === name);
    if (!section) {
      section = { name, indices: [] };
      sections.push(section);
    }
    section.indices.push(index);
  });
  return sections;
}
export function examStorageKey(userId: number, attemptId: number) {
  return `tutornear:exam:${userId}:${attemptId}`;
}
export function restoreExamNavigation(
  serialized: string | null,
  questionIds: number[],
): ExamNavigation {
  try {
    const value = serialized ? JSON.parse(serialized) : {};
    const valid = (items: unknown) =>
      Array.isArray(items)
        ? [
            ...new Set(
              items.filter(
                (id): id is number =>
                  Number.isSafeInteger(id) && questionIds.includes(id),
              ),
            ),
          ]
        : [];
    return {
      visited: valid(value.visited),
      reviewed: valid(value.reviewed),
      currentQuestion: questionIds.includes(value.currentQuestion)
        ? value.currentQuestion
        : questionIds[0],
    };
  } catch {
    return { visited: [], reviewed: [], currentQuestion: questionIds[0] };
  }
}
