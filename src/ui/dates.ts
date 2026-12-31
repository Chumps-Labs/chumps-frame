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

/** "Just now", "28 minutes ago", and after an hour the time itself. */
export function ago(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  return humanDate(iso);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function humanDate(iso: string): string {
  const date = new Date(iso);
  const group = dayGroup(iso);
  if (group === "Today") return `Today, ${clock(date)}`;
  if (group === "Yesterday") return "Yesterday";
  const year = date.getFullYear() === new Date().getFullYear() ? "" : ` ${date.getFullYear()}`;
  return `${date.getDate()} ${MONTHS[date.getMonth()]}${year}`;
}
