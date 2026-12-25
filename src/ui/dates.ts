/** Dates the way people say them: "Today, 4:12 pm", "Yesterday", "12 Dec". */

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

export type DayGroup = "Today" | "Yesterday" | "Earlier";

export function dayGroup(iso: string): DayGroup {
  const days = Math.round((startOfDay(new Date()) - startOfDay(new Date(iso))) / 86_400_000);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : "Earlier";
}

const clock = (date: Date) =>
  `${date.getHours() % 12 || 12}:${String(date.getMinutes()).padStart(2, "0")} ${date.getHours() < 12 ? "am" : "pm"}`;

/** For the middle of a sentence: "today, 4:12 pm". */
export const humanDateInline = (iso: string) => humanDate(iso).replace(/^[TY]/, (letter) => letter.toLowerCase());

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function humanDate(iso: string): string {
  const date = new Date(iso);
  const group = dayGroup(iso);
  if (group === "Today") return `Today, ${clock(date)}`;
  if (group === "Yesterday") return "Yesterday";
  const year = date.getFullYear() === new Date().getFullYear() ? "" : ` ${date.getFullYear()}`;
  return `${date.getDate()} ${MONTHS[date.getMonth()]}${year}`;
}
