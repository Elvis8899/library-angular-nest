import { z } from "zod";
import { dayIn } from "./clock.js";

// Days are yyyy-MM-dd, as Clock's today, and months yyyy-MM

/** A day for a `@db.Date` column, which Prisma takes as midnight UTC. */
export const toDbDate = (day: string): Date => new Date(`${day}T00:00:00.000Z`);

/** The day a `@db.Date` column holds. */
export const fromDbDate = (date: Date): string =>
  date.toISOString().slice(0, 10);

/** A `@db.Date` column, read in its row's schema as the day it holds. */
export const DbDateColumn = z.date().transform(fromDbDate);

/** A month's first and last day. */
export const monthDays = (month: string): { first: string; last: string } => {
  const last = toDbDate(`${month}-01`);
  // Day 0 of the next month is this month's last day
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  return { first: `${month}-01`, last: fromDbDate(last) };
};

const hour = 3_600_000;

/**
 * The instant a day starts in a time zone, so a period of days filters a
 * column of instants: `dayStartIn("America/Sao_Paulo")("2026-01-15")` is
 * 03:00 UTC. Daylight saving included: a day whose midnight the clocks skip
 * starts at its first hour.
 */
export const dayStartIn = (timeZone: string) => {
  const dayOf = dayIn(timeZone);
  return (day: string): Date => {
    // Zones go from 14 hours ahead of UTC to 12 behind: the first quarter
    // of an hour that's in the day, where every offset and change falls
    let before = toDbDate(day).getTime() - 15 * hour;
    let within = before + 28 * hour;
    while (within - before > hour / 4) {
      const middle =
        before + Math.floor((within - before) / (hour / 2)) * (hour / 4);
      if (dayOf(new Date(middle)) < day) before = middle;
      else within = middle;
    }
    return new Date(within);
  };
};

/**
 * A moment in an entity, given as an ISO string, a timestamp or a Date.
 * `null` stands for now, for a row that arrives without one.
 */
export const DateType = z.preprocess(
  (value) => (value === null ? new Date() : value),
  z.union([z.date(), z.string(), z.number()]).pipe(z.coerce.date()),
);
export type DateType = z.infer<typeof DateType>;

/** An entity's `createdAt` and `updatedAt`, now for a new one:
 * `BaseDateEntity.extend({ … })`. */
export const BaseDateEntity = z.object({
  createdAt: DateType.default(() => new Date()),
  updatedAt: DateType.default(() => new Date()),
});
export type BaseDateEntity = z.infer<typeof BaseDateEntity>;
