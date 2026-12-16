import { describe, expect, it } from "vitest";

import { hotelCalendarDate } from "@/lib/hotel-time";
import { validateStayAndSlot } from "@/lib/reservation-slot-validation";
import { receptionSlotStartsFor, slotStartsFor } from "@/lib/reservations";

const day = "2026-12-14";
const beforeMidnight = Date.parse("2026-12-14T02:59:59Z");
const midnight = Date.parse("2026-12-14T03:00:00Z");
const endOfFirstGymSlot = Date.parse("2026-12-14T04:00:00Z");

describe("H3 — fronteiras do dia do hotel", () => {
  it("vira o dia civil em São Paulo às 03h UTC no cenário controlado", () => {
    expect(hotelCalendarDate(new Date(beforeMidnight))).toBe("2026-12-13");
    expect(hotelCalendarDate(new Date(midnight))).toBe(day);
  });

  it("aceita academia à meia-noite no dia de check-out e recusa ao terminar", () => {
    expect(validateStayAndSlot("gym", day, day, "00:00", day, midnight)).toBeNull();
    expect(validateStayAndSlot("gym", day, day, "00:00", day, endOfFirstGymSlot)).toMatch(/já passou/);
  });

  it("mantém as grades distintas e uma única entrada das 09h na recepção da piscina", () => {
    expect(slotStartsFor("pool")).toHaveLength(12);
    expect(receptionSlotStartsFor("pool").filter((slot) => slot === "09:00:00")).toHaveLength(1);
    expect(slotStartsFor("pool")).not.toContain("09:00:00");
    expect(slotStartsFor("gym")).toHaveLength(24);
    expect(slotStartsFor("gym")).toContain("23:00:00");
    expect(validateStayAndSlot("gym", day, day, "09:00", day, midnight)).toBeNull();
    expect(validateStayAndSlot("pool", day, day, "09:00", day, midnight)).toBe("Horário inválido.");
  });
});

describe("H3-D01 — formato completo do horário", () => {
  it.each([
    { facility: "pool", slot: "13:00:00:" },
    { facility: "gym", slot: "09:00:00:" },
  ] as const)("recusa segmento extra no horário de $facility", ({ facility, slot }) => {
    expect(validateStayAndSlot(facility, day, day, slot, day, midnight)).toBe("Horário inválido.");
  });
});
