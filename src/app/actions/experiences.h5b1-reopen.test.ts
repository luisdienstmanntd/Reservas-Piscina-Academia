import { beforeEach, expect, it, vi } from "vitest";
import { reopenExperience } from "./experiences";
const m = vi.hoisted(() => ({ auth: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/reception-auth", () => ({ readReceptionAuthed: m.auth }));
vi.mock("@/lib/supabase/admin", () => ({ getAdminClient: () => ({ rpc: m.rpc }) }));
beforeEach(() => { vi.resetAllMocks(); m.auth.mockResolvedValue(true); m.rpc.mockResolvedValue({ data: true, error: null }); });
it("recusa reabertura sem sessão autenticada", async () => {
  m.auth.mockResolvedValue(false);
  expect(await reopenExperience({ experience: "wine", day: "2098-04-01" })).toMatchObject({ ok: false });
  expect(m.rpc).not.toHaveBeenCalled();
});
it("não autoriza reabertura de cinema", async () => {
  expect(await reopenExperience({ experience: "cinema", day: "2098-04-01" })).toMatchObject({ ok: false });
  expect(m.rpc).not.toHaveBeenCalled();
});
it.each(["wine", "pizza"])("executa reabertura autenticada de %s", async (experience) => {
  expect(await reopenExperience({ experience, day: "2098-04-01" })).toEqual({ ok: true });
  expect(m.rpc).toHaveBeenCalledWith("h5b_reopen_experience", { kind: experience, session_day: "2098-04-01" });
});
it("não informa sucesso se o banco não confirmar", async () => {
  m.rpc.mockResolvedValue({ data: false, error: null });
  expect(await reopenExperience({ experience: "pizza", day: "2098-04-01" })).toMatchObject({ ok: false });
});
