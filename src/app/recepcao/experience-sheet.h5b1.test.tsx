// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const a = vi.hoisted(() => ({ loadExperience: vi.fn(), reopenExperience: vi.fn(), moveExperience: vi.fn(), editCinemaSession: vi.fn(), editExperienceDetails: vi.fn(), setupExperience: vi.fn(), saveExperienceBooking: vi.fn(), savePizzaCapacity: vi.fn(), saveWineCapacity: vi.fn(), deleteExperienceBooking: vi.fn(), deleteExperience: vi.fn(), loadExperienceHistory: vi.fn() }));
vi.mock("@/app/actions/experiences", () => a);
import { ExperienceSheet } from "./experience-sheet";
beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);
it("mostra ocupação desconhecida quando cinema possui pax legado nulo", async () => {
  a.loadExperience.mockResolvedValue({ ok: true, session: { title: "Filme", start_time: "19:00", capacity: 5 }, bookings: [{ line: 1, customer: "guest", apartment: "101", name: "Sintético", pax: null }], dayCancelled: false });
  render(<ExperienceSheet experience="cinema" day="2098-01-01" />);
  expect(await screen.findByText(/Ocupação desconhecida/)).toBeTruthy();
});
it("informa e solicita reabertura sem reativar inscrições", async () => {
  a.loadExperience.mockResolvedValueOnce({ ok: true, session: null, bookings: [], dayCancelled: true, capacity: 12 })
    .mockResolvedValue({ ok: true, session: null, bookings: [], dayCancelled: false, capacity: 12 });
  a.reopenExperience.mockResolvedValue({ ok: true });
  render(<ExperienceSheet experience="pizza" day="2098-01-01" />);
  expect(await screen.findByText(/inscrições canceladas não serão reativadas/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Reabrir experiência" }));
  await waitFor(() => expect(a.reopenExperience).toHaveBeenCalledWith({ experience: "pizza", day: "2098-01-01" }));
});
