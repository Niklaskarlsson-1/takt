/** Har tidpunkten passerats? Ligger i en egen funktion så att komponenter kan vara rena. */
export function isPast(date: Date): boolean {
  return date.getTime() < Date.now();
}
