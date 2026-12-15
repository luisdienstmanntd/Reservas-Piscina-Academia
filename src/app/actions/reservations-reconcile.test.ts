import { beforeEach, describe, expect, it, vi } from "vitest";
import { blocksAware } from "./test-blocks";

const mocks = vi.hoisted(() => ({
  getAdminClient: vi.fn(),
  getValidatedGuestStay: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("@/lib/reception-auth", () => ({ readReceptionAuthed: vi.fn() }));
vi.mock("@/app/actions/stays", () => ({ getValidatedGuestStay: mocks.getValidatedGuestStay }));
vi.mock("@/lib/supabase/admin", () => ({
  getAdminClient: mocks.getAdminClient,
  supabaseConfigErrorMessage: () => "indisponível",
}));

import { listMyReservations, readGuestReservationForReconciliation } from "./reservations";

const currentStay = { id: "stay-current", apartmentNumber: "101", checkoutDate: "2099-01-03" };
const reservationId = "11111111-1111-4111-8111-111111111111";

function fakeDb(row: unknown) {
  const seen: Array<[string, unknown]> = [];
  const query: Record<string, unknown> = {};
  query.eq = (column: string, value: unknown) => (seen.push([column, value]), query);
  query.maybeSingle = () => Promise.resolve({ data: row, error: null });
  mocks.getAdminClient.mockReturnValue({ from: () => ({ select: () => query }) });
  return seen;
}

describe("readGuestReservationForReconciliation", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    blocksAware(mocks.getAdminClient);
    mocks.getValidatedGuestStay.mockResolvedValue(currentStay);
  });

  it("retorna somente a hora se a reserva está vinculada à estadia atual", async () => {
    const seen = fakeDb({ id: reservationId, slot_start: "14:00:00", stay_id: currentStay.id, guest_checkout_date: "2099-01-03" });
    expect(await readGuestReservationForReconciliation({
      facility: "pool", reservationDate: "2099-01-02",
      reservationId, checkoutDate: currentStay.checkoutDate,
    })).toMatchObject({ ok: true, slotStart: "14:00:00" });
    expect(seen).toContainEqual(["id", reservationId]);
    expect(seen).not.toContainEqual(["guest_checkout_date", currentStay.checkoutDate]);
  });

  it("não reconcilia reserva vinculada a outra estadia", async () => {
    fakeDb({ id: reservationId, slot_start: "14:00:00", stay_id: "stay-previous", guest_checkout_date: "2098-01-03" });
    expect(await readGuestReservationForReconciliation({
      facility: "pool", reservationDate: "2099-01-02",
      reservationId, checkoutDate: currentStay.checkoutDate,
    })).toMatchObject({ ok: true, slotStart: null });
  });

  it("não reconcilia reserva sem vínculo mesmo com check-out coincidente", async () => {
    const seen = fakeDb({ id: reservationId, slot_start: "14:00:00", stay_id: null, guest_checkout_date: currentStay.checkoutDate });
    expect(await readGuestReservationForReconciliation({
      facility: "pool", reservationDate: "2099-01-02",
      reservationId, checkoutDate: currentStay.checkoutDate,
    })).toMatchObject({ ok: true, slotStart: null });
    expect(seen).toContainEqual(["stay_id", currentStay.id]);
    fakeDb({ id: reservationId, slot_start: "14:00:00", stay_id: null, guest_checkout_date: "2098-01-03" });
    expect(await readGuestReservationForReconciliation({
      facility: "pool", reservationDate: "2099-01-02",
      reservationId, checkoutDate: currentStay.checkoutDate,
    })).toMatchObject({ ok: true, slotStart: null });
  });

  it("não revela contato nem observações", async () => {
    fakeDb({
      id: reservationId, slot_start: "14:00:00", stay_id: currentStay.id, guest_checkout_date: "2099-01-03",
      guest_name: "sintético", guest_whatsapp: "fixture", notes: "fixture",
    });
    const result = await readGuestReservationForReconciliation({
      facility: "pool", reservationDate: "2099-01-02",
      reservationId, checkoutDate: currentStay.checkoutDate,
    });
    expect(result).not.toHaveProperty("guestName");
    expect(result).not.toHaveProperty("guestWhatsapp");
    expect(result).not.toHaveProperty("notes");
  });

  it("falha fechada sem estadia, para ID inválido e em erro do banco", async () => {
    mocks.getValidatedGuestStay.mockResolvedValueOnce(null);
    expect(await readGuestReservationForReconciliation({
      facility: "pool", reservationDate: "2099-01-02",
      reservationId, checkoutDate: currentStay.checkoutDate,
    })).toMatchObject({ ok: false });

    mocks.getValidatedGuestStay.mockResolvedValue(currentStay);
    const errorQuery: Record<string, unknown> = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: { code: "503" } }),
    };
    mocks.getAdminClient.mockReturnValue({ from: () => ({ select: () => errorQuery }) });
    expect(await readGuestReservationForReconciliation({
      facility: "pool", reservationDate: "2099-01-02",
      reservationId, checkoutDate: currentStay.checkoutDate,
    })).toMatchObject({ ok: false });

    expect(await readGuestReservationForReconciliation({
      facility: "pool", reservationDate: "2099-01-02", reservationId: "bad",
      checkoutDate: currentStay.checkoutDate,
    })).toMatchObject({ ok: false });
  });
});

describe("listMyReservations", () => {
  it("lista apenas reservas vinculadas ao token, mesmo com duas estadias no apartamento", async () => {
    const rows = [
      { id: "desk", facility: "pool", reservation_date: "2099-01-02", slot_start: "13:00:00", stay_id: null },
      { id: "old", facility: "pool", reservation_date: "2099-01-02", slot_start: "14:00:00", stay_id: "stay-previous" },
      { id: "own", facility: "pool", reservation_date: "2099-01-02", slot_start: "15:00:00", stay_id: currentStay.id },
    ];
    const eqs: Array<[string, unknown]> = [];
    const query: Record<string, unknown> = {};
    query.eq = (c: string, v: unknown) => (eqs.push([c, v]), query);
    query.gte = query.lte = () => query;
    query.limit = () => Promise.resolve({ data: rows, error: null });
    mocks.getValidatedGuestStay.mockResolvedValue(currentStay);
    mocks.getAdminClient.mockReturnValue({ from: () => ({ select: () => query }) });
    const result = await listMyReservations();
    expect(eqs).toContainEqual(["stay_id", currentStay.id]);
    expect(result.ok && result.items.map((row) => row.id)).toEqual(["own"]);
    mocks.getValidatedGuestStay.mockResolvedValue({ ...currentStay, id: "stay-previous" });
    const previous = await listMyReservations();
    expect(previous.ok && previous.items.map((row) => row.id)).toEqual(["old"]);
  });
});
