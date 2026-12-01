import { describe, expect, it } from "vitest";
import {
  buildMedicationPlan,
  buildTimerPlan,
  careClockTimes,
  carePreview,
  upcomingReminderTimes,
  type DeviceReminder,
} from "./reminderPlan";

const timer: DeviceReminder = {
  id: "synthetic",
  title: "Prueba",
  kind: "timer",
  at: "2026-11-17T00:00:00Z",
};

describe("device reminder plan", () => {
  it("plans future timers only and never schedules timeless or disabled care", () => {
    expect(
      upcomingReminderTimes(timer, Date.parse("2026-11-16T23:59:00Z")),
    ).toEqual(["2026-11-17T00:00:00.000Z"]);
    expect(
      upcomingReminderTimes(timer, Date.parse("2026-11-17T00:01:00Z")),
    ).toEqual([]);
    expect(upcomingReminderTimes({ ...timer, kind: "care", at: "" }, 0)).toEqual(
      [],
    );
    expect(upcomingReminderTimes({ ...timer, enabled: false }, 0)).toEqual([]);
  });

  it("uses elapsed hours, excludes the end and omits past doses on restoration", () => {
    const medicine = {
      ...timer,
      kind: "medicine" as const,
      medicationSchedule: {
        medicineId: "m",
        start: "2026-11-16T10:00:00Z",
        intervalHours: 12,
        days: 2,
      },
    };
    expect(
      upcomingReminderTimes(medicine, Date.parse("2026-11-16T12:00:00Z")),
    ).toEqual([
      "2026-11-16T22:00:00.000Z",
      "2026-11-17T10:00:00.000Z",
      "2026-11-17T22:00:00.000Z",
    ]);
  });

  it("rejects invalid schedule data instead of silently scheduling different intervals", () => {
    for (const hours of [0, -1, Infinity, NaN]) {
      expect(() =>
        upcomingReminderTimes(
          {
            ...timer,
            medicationSchedule: {
              medicineId: "m",
              start: timer.at,
              intervalHours: hours,
              days: 1,
            },
          },
          0,
        ),
      ).toThrow();
    }
    expect(() =>
      upcomingReminderTimes({ ...timer, at: "not-a-date" }, 0),
    ).toThrow();
  });
});

describe("daily care clock times", () => {
  it("keeps explicit local times, sorts them and omits elapsed hours today", () => {
    const now = new Date(2026, 10, 18, 12, 0).getTime();
    const reminder: DeviceReminder = {
      ...timer,
      kind: "care",
      careSchedule: { times: ["20:30", "08:00"] },
    };
    const preview = upcomingReminderTimes(reminder, now).map(
      (t) => new Date(t),
    );
    expect(preview).toHaveLength(5);
    expect(preview[0]!.getDate()).toBe(18);
    expect(preview.map((d) => [d.getHours(), d.getMinutes()])).toEqual([
      [20, 30],
      [8, 0],
      [20, 30],
      [8, 0],
      [20, 30],
    ]);
    expect(
      upcomingReminderTimes({ ...reminder, enabled: false }, now),
    ).toEqual([]);
  });

  it("rejects missing, duplicate and malformed clocks rather than inferring meal times", () => {
    for (const times of [
      [],
      [""],
      ["8:00"],
      ["24:00"],
      ["12:60"],
      ["08:00", "08:00"],
      Array(7).fill("08:00"),
    ]) {
      expect(() => careClockTimes(times)).toThrow();
    }
    expect(careClockTimes(["20:00", "08:00"])).toEqual(["08:00", "20:00"]);
    expect(() => carePreview(["08:00"], NaN)).toThrow();
  });

  it("preserves 08:00 local across Chile daylight-saving changes instead of adding 24 elapsed hours", () => {
    const tz = "America/Santiago";
    const hourFormatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      hour: "2-digit",
      hourCycle: "h23",
    });
    const localHour = (iso: string) => Number(hourFormatter.format(new Date(iso)));

    // 2026-09-05 07:00 CLT (UTC-4) -> spring forward on 2026-09-06 00:00 CLT (UTC-3)
    const spring = carePreview(
      ["08:00"],
      Date.parse("2026-09-05T11:00:00Z"),
      tz,
    );
    // 2026-04-04 07:00 CLST (UTC-3) -> fall back on 2026-04-05 00:00 CLST (UTC-4)
    const fall = carePreview(
      ["08:00"],
      Date.parse("2026-04-04T10:00:00Z"),
      tz,
    );

    expect(spring.map(localHour)).toEqual([8, 8, 8]);
    expect(fall.map(localHour)).toEqual([8, 8, 8]);
    expect(
      (Date.parse(spring[1]!) - Date.parse(spring[0]!)) / 3600000,
    ).toBe(23);
    expect(
      (Date.parse(fall[1]!) - Date.parse(fall[0]!)) / 3600000,
    ).toBe(25);
  });
});

describe("buildTimerPlan and buildMedicationPlan", () => {
  it("builds a validated timer plan from integer minutes", () => {
    const now = Date.parse("2026-11-23T10:00:00Z");
    const plan = buildTimerPlan(45, now);
    expect(plan.minutes).toBe(45);
    expect(plan.targetAt).toBe("2026-11-23T10:45:00.000Z");
    expect(() => buildTimerPlan(0, now)).toThrow();
    expect(() => buildTimerPlan(10081, now)).toThrow();
  });

  it("builds a medication plan with first, next, last and total occurrences", () => {
    const plan = buildMedicationPlan({
      start: "2026-11-23T08:00:00Z",
      intervalHours: 8,
      days: 2,
      now: Date.parse("2026-11-23T10:00:00Z"),
    });
    expect(plan.total).toBe(6);
    expect(plan.first).toBe("2026-11-23T08:00:00.000Z");
    expect(plan.next).toBe("2026-11-23T16:00:00.000Z");
    expect(plan.last).toBe("2026-11-25T00:00:00.000Z");
    expect(() =>
      buildMedicationPlan({
        start: "invalid",
        intervalHours: 8,
        days: 2,
      }),
    ).toThrow();
  });
});
