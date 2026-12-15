import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { saveExperienceBooking } from "./experiences";
const m = vi.hoisted(() => ({ auth: vi.fn(), fetch: vi.fn() }));
vi.mock("@/lib/reception-auth", () => ({ readReceptionAuthed: m.auth }));
vi.mock("@/lib/supabase/admin", () => ({ getAdminClient: () => createClient("http://localhost:3348", "synthetic", { auth: { persistSession: false }, global: { fetch: m.fetch } }) }));
const key = { experience: "cinema", day: "2098-01-01", line: 1 };
const booking = { customer: "guest", apartment: "101", name: "Grupo sintético", revision: null };
beforeEach(() => { vi.resetAllMocks(); m.auth.mockResolvedValue(true); });
describe("cinema: quantidade de pessoas", () => {
  it.each([undefined, 0, -1, 1.5, "2"])("rejeita quantidade inválida %s sem acesso ao banco", async (pax) => {
    expect(await saveExperienceBooking(key, { ...booking, pax })).toMatchObject({ ok: false });
    expect(m.fetch).not.toHaveBeenCalled();
  });
  it("persiste quantidade informada sem inferir dos nomes", async () => {
    m.fetch.mockResolvedValueOnce(new Response(JSON.stringify({ day: key.day }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ ...booking, pax: 2, line: 1 }]), { status: 201 }));
    expect(await saveExperienceBooking(key, { ...booking, pax: 2 })).toMatchObject({ ok: true });
    expect(JSON.parse(m.fetch.mock.calls[1][1].body)).toMatchObject({ name: booking.name, pax: 2 });
  });
});
