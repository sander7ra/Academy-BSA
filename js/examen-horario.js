const DAY = 86_400_000;
const HOUR = 3_600_000;
export const TRIAL_DAY = 20794; // Lunes 2026-12-07, ID separado del examen regular.
const zone = "America/Mexico_City";
const dateParts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
const longDate = new Intl.DateTimeFormat("es-MX", { timeZone: zone, dateStyle: "full" });

export function dayNumber(date = new Date()) {
  const parts = Object.fromEntries(dateParts.formatToParts(date).map(({type, value}) => [type, value]));
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day) / DAY;
}
export function fridayOfWeek(date = new Date()) {
  const day = dayNumber(date);
  return day + 4 - ((new Date(day * DAY).getUTCDay() + 6) % 7);
}
export function parseExamDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== value) return null;
  const day = +date / DAY;
  return day >= 10000 && day <= 99999 && (day === TRIAL_DAY || date.getUTCDay() === 5) ? day : null;
}
export function examWindow(day) {
  // CDMX usa UTC−6. La regla en Firestore aplica los mismos límites.
  return { opens: day * DAY + 14 * HOUR, closes: day * DAY + 29 * HOUR };
}
export function editorLocked(day, now = Date.now()) {
  return day === TRIAL_DAY || now >= examWindow(day).opens;
}
export const dateInputValue = day => new Date(day * DAY).toISOString().slice(0, 10);
export const examDateLabel = day => longDate.format(new Date(examWindow(day).opens));
