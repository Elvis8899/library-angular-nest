import { describe, expect, it } from "vitest";
import { Container } from "../application/container.js";
import { RealUUIDGeneratorService } from "../uuid/realUUIDGenerator.service.js";
import { uuidProviders } from "../uuid/uuid.providers.js";
import { Clock, dayIn, SystemClock } from "./clock.js";
import { clockProviders } from "./clock.providers.js";

describe("SystemClock", () => {
  it("Should tell the time, and today in the business's time zone", () => {
    const clock = new Container(clockProviders("Africa/Luanda")).get(Clock);

    expect(clock).toBeInstanceOf(SystemClock);
    expect(Math.abs(clock.now().getTime() - Date.now())).toBeLessThan(1000);
    expect(clock.today()).toBe(dayIn("Africa/Luanda")(clock.now()));
  });

  it("Should write a moment's day in a time zone", () => {
    const lateEvening = new Date("2026-10-22T02:00:00Z");

    expect(dayIn("America/Sao_Paulo")(lateEvening)).toBe("2026-10-21");
    expect(dayIn("Africa/Luanda")(lateEvening)).toBe("2026-10-22");
  });
});

describe("RealUUIDGeneratorService", () => {
  it("Should make new random ids", () => {
    const uuids = new Container(uuidProviders).get(RealUUIDGeneratorService);

    const [first, second] = [uuids.generateUUID(), uuids.generateUUID()];

    expect(first).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(first).not.toBe(second);
  });
});
