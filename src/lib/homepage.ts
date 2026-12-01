import type { DisplayTeacher } from "@/utils/teacherDisplay";

export function teacherBrowseHref(isAuthenticated: boolean, destination = "/student"): string {
  return isAuthenticated ? destination : `/login?next=${encodeURIComponent(destination)}`;
}

export function getFeaturedCourses(teachers: DisplayTeacher[]): string[] {
  return [...new Set(teachers.flatMap((teacher) => teacher.courses).filter(Boolean))].slice(0, 8);
}
