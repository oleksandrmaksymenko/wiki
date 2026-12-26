const dateTimeFormat = new Intl.DateTimeFormat("uk-UA", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Kyiv" });
const dateFormat = new Intl.DateTimeFormat("uk-UA", { dateStyle: "long", timeZone: "Europe/Kyiv" });

export function formatDateTime(date: Date) {
  return dateTimeFormat.format(date);
}

export function formatDate(date: Date) {
  return dateFormat.format(date);
}
