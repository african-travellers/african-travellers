export function money(amount: number, currency: string): string {
  return `${currency} ${amount.toLocaleString("en-US", {
    maximumFractionDigits: 0,
  })}`;
}

export function dateShort(d: Date): string {
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function dateRange(start: Date, end: Date): string {
  return `${dateShort(start)} → ${dateShort(end)}`;
}
