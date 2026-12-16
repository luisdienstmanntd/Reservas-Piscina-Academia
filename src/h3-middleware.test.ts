import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { middleware } from "@/middleware";

const origin = "http://localhost:3200";
const fixture = "sintetico-h3";
const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-14T03:00:00Z"));
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fixture-h3-sem-servico");
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function guestRequest() {
  return new NextRequest(origin + "/hospede/piscina", {
    headers: { cookie: "guest_token=" + fixture },
  });
}

describe("H3 — contrato do middleware com lookup substituído", () => {
  it("aceita o link e o mesmo token volta a abrir a rota no dia de check-out", async () => {
    fetchMock.mockImplementation(async () => Response.json([
      { apartment_number: "101", checkout_date: "2026-12-14" },
    ]));
    const linked = await middleware(new NextRequest(origin + "/?token=" + fixture));
    expect(linked.headers.get("location")).toBe(origin + "/");
    expect(linked.cookies.get("guest_token")?.httpOnly).toBe(true);
    const reused = await middleware(guestRequest());
    expect(reused.headers.get("location")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("recusa acesso sem token, sem consultar o serviço", async () => {
    const response = await middleware(new NextRequest(origin + "/hospede/academia"));
    expect(response.headers.get("location")).toBe(origin + "/acesso-negado");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    { label: "inexistente", rows: [] },
    { label: "vencido", rows: [{ apartment_number: "101", checkout_date: "2026-12-13" }] },
  ])("recusa token $label e limpa o cookie", async ({ rows }) => {
    fetchMock.mockResolvedValue(Response.json(rows));
    const response = await middleware(guestRequest());
    expect(response.headers.get("location")).toBe(origin + "/acesso-negado");
    expect(response.cookies.get("guest_token")?.maxAge).toBe(0);
  });

  it("diferencia falha de conexão e mantém o cookie anterior", async () => {
    fetchMock.mockRejectedValue(new Error("fixture indisponível"));
    const response = await middleware(guestRequest());
    expect(response.headers.get("location")).toBe(origin + "/indisponivel");
    expect(response.cookies.get("guest_token")).toBeUndefined();
  });
});
