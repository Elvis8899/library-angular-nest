/**
 * The time, injected so rules never read `new Date()` themselves and tests
 * can fix "today".
 */
export abstract class Clock {
  abstract now: () => Date;
  /** Today in the business's time zone, yyyy-MM-dd. */
  abstract today: () => string;
}

/** The day a moment falls on in a time zone, yyyy-MM-dd. */
export const dayIn = (timeZone: string) => {
  // en-CA writes days as yyyy-MM-dd
  const format = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return (instant: Date): string => format.format(instant);
};

/** The system's time; its days in the business's time zone
 * (`America/Sao_Paulo`, `Africa/Luanda`). */
export class SystemClock implements Clock {
  private readonly dayOf: (instant: Date) => string;

  constructor(timeZone: string) {
    this.dayOf = dayIn(timeZone);
  }

  now = (): Date => new Date();
  today = (): string => this.dayOf(this.now());
}
