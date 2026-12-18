import { SystemClock } from "@elvis8899/kit-server";
import { businessTimeZone } from "@library/contracts";
import {
  businessDateOf,
  businessDayStart,
} from "@shared/utils/domain/businessDate";
import { FakeClock } from "@test/util/fakeClock";

describe("[Unit] Business dates", () => {
  it("Should start a day at midnight in America/Sao_Paulo (UTC-3)", () => {
    expect(businessDayStart("2026-01-15")).toEqual(
      new Date("2026-01-15T03:00:00Z"),
    );
    expect(businessDateOf(businessDayStart("2026-01-15"))).toBe("2026-01-15");
  });
});

describe("[Unit] Clocks", () => {
  it("Should give the current instant and its business day", () => {
    const clock = new SystemClock(businessTimeZone);
    const before = Date.now();

    const now = clock.now().getTime();

    expect(now).toBeGreaterThanOrEqual(before);
    expect(clock.today()).toBe(businessDateOf(new Date()));
  });

  it("Should stop the fake clock on 2026-10-21, a day it can move", () => {
    const clock = new FakeClock();

    expect(clock.today()).toBe("2026-10-21");
    // 01:00 UTC is still the day before in São Paulo
    expect(clock.set("2026-10-22T01:00:00Z").today()).toBe("2026-10-21");
  });
});
