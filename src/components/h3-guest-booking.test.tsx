// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GuestBooking } from "@/components/guest-booking";

const mocks = vi.hoisted(() => ({
  change: vi.fn(),
  summary: vi.fn(),
  reconcile: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("@/app/actions/reservations", () => ({
  changeGuestReservation: mocks.change,
  createGuestReservation: vi.fn(),
  getReservationDaySummary: mocks.summary,
  readGuestReservationForReconciliation: mocks.reconcile,
}));
vi.mock("@/app/actions/stays", () => ({ saveStayGuestContact: vi.fn() }));
vi.mock("@/lib/hotel-time", () => ({ hotelCalendarDate: () => "2026-12-14" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }) }));
vi.mock("sonner", () => ({ toast: { error: mocks.error, success: mocks.success } }));
vi.mock("@/components/ui/calendar", () => ({
  Calendar: ({ onSelect }: { onSelect: (date: Date) => void }) => (
    <button type="button" onClick={() => onSelect(new Date(2026, 11, 15))}>Escolher dia de teste</button>
  ),
}));

beforeEach(() => {
  mocks.summary.mockResolvedValue({
    ok: true,
    occupiedSlots: ["13:00:00"],
    ownSlot: "13:00:00",
    ownReservationId: "11111111-1111-4111-8111-111111111111",
    ownApartmentBooked: true,
    serverNowMs: Date.parse("2026-12-14T13:00:00Z"),
  });
  mocks.reconcile.mockResolvedValue({ ok: true, slotStart: "14:00:00" });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function renderBooking() {
  return render(
    <GuestBooking
      facility="pool"
      apartmentNumber="101"
      guestCheckoutDate="2026-12-15"
      savedContact={{ name: "Fixture", whatsapp: "" }}
    />,
  );
}

async function openChangeDialog() {
  renderBooking();
  fireEvent.click(screen.getByRole("button", { name: "Escolher dia de teste" }));
  fireEvent.click(await screen.findByRole("button", { name: "14h00 – 15h00, disponível" }));
  fireEvent.click(screen.getByRole("button", { name: "Alterar" }));
}

describe("H3-D02 — resultado de alteração de reserva", () => {
  it("mostra sucesso só quando a action confirma a gravação", async () => {
    mocks.change.mockResolvedValue({ ok: true, data: { id: "fixture-reservation" } });
    await openChangeDialog();
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith("Reserva alterada!"));
  });

  it("mostra rejeição recebida do servidor sem marcá-la como desconhecida", async () => {
    mocks.change.mockResolvedValue({ ok: false, code: "conflict", error: "Horário ocupado." });
    await openChangeDialog();
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Horário ocupado."));
    expect(mocks.error).not.toHaveBeenCalledWith(expect.stringMatching(/confirmar/i));
  });

  it("resposta perdida com leitura do horário novo reconcilia sucesso sem repetir troca", async () => {
    mocks.change.mockRejectedValue(new Error("fixture sem resposta"));
    mocks.reconcile.mockResolvedValueOnce({ ok: true, slotStart: "14:00:00" });
    await openChangeDialog();
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith("Reserva alterada!"));
    expect(mocks.change).toHaveBeenCalledTimes(1);
    expect(mocks.reconcile).toHaveBeenCalledTimes(1);
  });

  it("resposta perdida com horário antigo ainda presente informa resultado incerto e permite conferir de novo", async () => {
    mocks.change.mockRejectedValue(new Error("fixture sem resposta"));
    mocks.reconcile.mockResolvedValue({ ok: true, slotStart: "13:00:00" });
    await openChangeDialog();
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(expect.stringMatching(/não foi possível confirmar/i)));
    expect(mocks.error.mock.calls.at(-1)?.[0]).not.toMatch(/nada foi alterado/i);
    expect(mocks.reconcile).toHaveBeenCalledTimes(2);
    expect(mocks.change).toHaveBeenCalledTimes(1);
  });

  it("falha de reconciliação informa resultado incerto sem revelar detalhes", async () => {
    mocks.change.mockRejectedValue(new Error("fixture sem resposta"));
    mocks.reconcile.mockResolvedValue({ ok: false });
    await openChangeDialog();
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(expect.stringMatching(/não foi possível confirmar/i)));
    expect(mocks.change).toHaveBeenCalledTimes(1);
  });

  it("reserva vinculada a outra estadia não revela nem consulta sua hora para reconciliação", async () => {
    mocks.change.mockRejectedValue(new Error("fixture sem resposta"));
    mocks.reconcile.mockResolvedValue({ ok: true, slotStart: null });
    await openChangeDialog();
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(expect.stringMatching(/não foi possível confirmar/i)));
    expect(mocks.change).toHaveBeenCalledTimes(1);
  });

  it("duplo clique enquanto a action está pendente não reenvia a alteração", async () => {
    let resolveChange!: (result: { ok: true; data: { id: string } }) => void;
    mocks.change.mockImplementation(() => new Promise((resolve) => { resolveChange = resolve; }));
    renderBooking();
    fireEvent.click(screen.getByRole("button", { name: "Escolher dia de teste" }));
    fireEvent.click(await screen.findByRole("button", { name: "14h00 – 15h00, disponível" }));
    const confirm = screen.getByRole("button", { name: "Alterar" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(mocks.change).toHaveBeenCalledTimes(1);
    await act(async () => resolveChange({ ok: true, data: { id: "fixture-reservation" } }));
  });
});
