import { describe, expect, it } from "vitest";
import {
  BaseDateEntity,
  DateType,
  dayStartIn,
  DbDateColumn,
  fromDbDate,
  monthDays,
  toDbDate,
} from "./days.js";

describe("Days", () => {
  it("Should keep a day as midnight UTC and read it back", () => {
    expect(toDbDate("2026-01-15")).toEqual(new Date("2026-01-15T00:00:00Z"));
    expect(fromDbDate(toDbDate("2026-01-15"))).toBe("2026-01-15");
    expect(DbDateColumn.parse(toDbDate("2026-01-15"))).toBe("2026-01-15");
  });

  it("Should give a month's first and last day", () => {
    expect(["2026-02", "2028-02", "2026-12", "2026-01"].map(monthDays)).toEqual(
      [
        { first: "2026-02-01", last: "2026-02-28" },
        { first: "2028-02-01", last: "2028-02-29" },
        { first: "2026-12-01", last: "2026-12-31" },
        { first: "2026-01-01", last: "2026-01-31" },
      ],
    );
  });

  it.each([
    ["America/Sao_Paulo", "2026-01-15", "2026-01-15T03:00:00.000Z"],
    ["Africa/Luanda", "2026-01-15", "2026-01-14T23:00:00.000Z"],
    ["UTC", "2026-01-15", "2026-01-15T00:00:00.000Z"],
    ["Asia/Kathmandu", "2026-01-15", "2026-01-14T18:15:00.000Z"],
    ["Pacific/Kiritimati", "2026-01-15", "2026-01-14T10:00:00.000Z"],
    ["Etc/GMT+12", "2026-01-15", "2026-01-15T12:00:00.000Z"],
    // Midnight skipped, its clocks going from 00:00 to 01:00
    ["America/Sao_Paulo", "2018-11-04", "2018-11-04T03:00:00.000Z"],
    // The evening before lived twice, its clocks going back to 23:00
    ["America/Sao_Paulo", "2018-02-18", "2018-02-18T03:00:00.000Z"],
  ])("Should start a day in %s: %s", (timeZone, day, start) => {
    expect(dayStartIn(timeZone)(day).toISOString()).toBe(start);
  });
});

describe("DateType", () => {
  it("Should read a string, a timestamp or a Date, and null as now", () => {
    const at = new Date("2026-03-01T12:00:00Z");
    const before = Date.now();

    expect(
      [at.toISOString(), at.getTime(), at].map((given) =>
        DateType.parse(given),
      ),
    ).toEqual([at, at, at]);
    expect(DateType.parse(null).getTime()).toBeGreaterThanOrEqual(before);
  });

  it("Should refuse what isn't a date", () => {
    expect(
      ["not a date", {}, [], true, undefined].map(
        (given) => DateType.safeParse(given).success,
      ),
    ).toEqual([false, false, false, false, false]);
  });

  it("Should date a new entity now", () => {
    const before = Date.now();

    const { createdAt, updatedAt } = BaseDateEntity.parse({});

    expect(createdAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(updatedAt.getTime()).toBeGreaterThanOrEqual(before);
  });
});
