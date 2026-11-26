export const formatNumber = (value: number): string =>
  new Intl.NumberFormat("en-US").format(value);

export const formatDate = (
  value: string | Date,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
): string => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en", options).format(date);
};

export const formatLabel = (value: string): string =>
  value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

export const titleInitials = (value: string): string =>
  value
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
