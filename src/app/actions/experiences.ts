"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";

import { isAllowedApartmentNumber } from "@/lib/apartment-codes";
import { normalizePhone } from "@/lib/phone";
import { PIZZA_DEFAULT_CAPACITY, PIZZA_MAX_ROWS, PIZZA_DEFAULT_PRICE_CENTS, WINE_DEFAULT_CAPACITY, experiences, type ExperienceBooking, type ExperienceSession } from "@/lib/experiences";
import { readReceptionAuthed } from "@/lib/reception-auth";
import { getAdminClient } from "@/lib/supabase/admin";

const keySchema = z.object({
  experience: z.enum(["cinema", "wine", "pizza"]),
  day: z.string().date(),
});
const lineSchema = keySchema.extend({ line: z.number().int().positive() }).refine(
  ({ experience, line }) => line <= (experience === "pizza" ? PIZZA_MAX_ROWS : experiences[experience].rows)
);
const setupSchema = z.object({
  title: z.string().trim().min(1).max(200),
  start_time: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/),
  capacity: z.number().int().min(1).max(5).optional(),
});
const count = z.number().int().min(0).max(999);
const bookingColumns = "line,revision,customer,apartment,name,pax,adults,children,notes";
const wineColumns = `${bookingColumns},numbers,phone`;
const pizzaColumns = `${bookingColumns},price_cents,numbers,phone,complimentary`;
const bookingSchema = z.object({
  customer: z.enum(["guest", "external"]),
  apartment: z.string().trim().optional(),
  name: z.string().trim().min(1).max(200),
  pax: count.optional(),
  adults: count.optional(),
  children: count.optional(),
  notes: z.string().trim().max(2000).optional(),
  price: z.string().trim().max(24).optional(),
  numbers: z.string().trim().regex(/^\d{0,30}$/).optional(),
  phone: z.string().trim().max(40).optional(),
  complimentary: z.boolean().optional(),
  revision: z.string().uuid().nullable(),
});
const accessError = "Sessão da recepção expirada ou banco indisponível.";
const invalid = { ok: false, error: "Confira os dados informados." } as const;
const conflict = { ok: false, conflict: true, error: "A planilha mudou em outra sessão. Recarregue antes de continuar." } as const;

async function receptionClient() {
  return (await readReceptionAuthed()) ? getAdminClient() : null;
}

export async function nextExperienceDay(input: unknown) {
  const db = await receptionClient();
  if (!db) return { ok: false, error: accessError } as const;
  const key = keySchema.safeParse(input);
  if (!key.success) return invalid;

  const { data, error } = await db.from("experience_sessions").select("day")
    .is("cancelled_at", null).eq("experience", key.data.experience).gte("day", key.data.day)
    .order("day").limit(1).maybeSingle<{ day: string }>();
  if (error) return { ok: false, error: "Não foi possível consultar a próxima sessão." } as const;
  return { ok: true, day: data?.day ?? null } as const;
}

export async function listExperienceDays(input: unknown) {
  const db = await receptionClient();
  if (!db) return { ok: false, error: accessError } as const;
  const key = keySchema.safeParse(input);
  if (!key.success) return invalid;

  const month = key.data.day.slice(0, 7);
  const { data, error } = await db.from("experience_sessions").select("day")
    .is("cancelled_at", null).eq("experience", key.data.experience)
    .gte("day", `${month}-01`).lte("day", key.data.day);
  if (error) return { ok: false, error: "Não foi possível consultar as datas." } as const;
  return { ok: true, days: data.map(({ day }) => day as string) } as const;
}

export async function loadExperience(input: unknown) {
  const db = await receptionClient();
  if (!db) return { ok: false, error: accessError } as const;
  const key = keySchema.safeParse(input);
  if (!key.success) return invalid;

  const [session, bookings, capacity, cancelledDay] = await Promise.all([
    db.from("experience_sessions").select("title,start_time,capacity").match(key.data).is("cancelled_at", null).maybeSingle<ExperienceSession>(),
    db.from("experience_bookings").select(key.data.experience === "pizza" ? pizzaColumns : key.data.experience === "wine" ? wineColumns : bookingColumns)
      .match(key.data).is("cancelled_at", null).returns<ExperienceBooking[]>(),
    key.data.experience === "pizza" || key.data.experience === "wine"
      ? db.from(key.data.experience === "pizza" ? "pizza_daily_capacity" : "wine_daily_capacity").select("capacity").eq("day", key.data.day).maybeSingle<{ capacity: number }>()
      : { data: null, error: null },
    db.from("experience_cancelled_days").select("day").match(key.data).maybeSingle<{ day: string }>(),
  ]);
  if (session.error || bookings.error || cancelledDay.error) {
    return { ok: false, error: "Não foi possível carregar a planilha." } as const;
  }
  if (key.data.experience === "pizza" || key.data.experience === "wine") {
    const fallback = key.data.experience === "wine" ? WINE_DEFAULT_CAPACITY : PIZZA_DEFAULT_CAPACITY;
    if (capacity.error) {
      const code = capacity.error.code ?? "";
      const status = Number((capacity.error as { status?: number }).status ?? 0);
      const capacityError = code === "42501" || status === 401 || status === 403 ? "authorization"
        : code === "PGRST000" || code === "PGRST001" || status === 503 || code === "" ? "connection" : "unexpected";
      return { ok: true, session: session.data, bookings: bookings.data, dayCancelled: Boolean(cancelledDay.data), capacity: null,
        capacityStatus: "unavailable", capacityError } as const;
    }
    if (capacity.data && !z.number().int().min(1).max(PIZZA_MAX_ROWS).safeParse(capacity.data.capacity).success) {
      return { ok: true, session: session.data, bookings: bookings.data, dayCancelled: Boolean(cancelledDay.data), capacity: null,
        capacityStatus: "unavailable", capacityError: "invalid" } as const;
    }
    return { ok: true, session: session.data, bookings: bookings.data, dayCancelled: Boolean(cancelledDay.data),
      capacity: capacity.data?.capacity ?? fallback,
      capacityStatus: capacity.data ? "configured" : "default" } as const;
  }
  return { ok: true, session: session.data, bookings: bookings.data, dayCancelled: Boolean(cancelledDay.data) } as const;
}

/** Consulta administrativa de cancelamentos; não inclui inscrições ativas. */
export async function loadExperienceHistory(input: unknown) {
  const db = await receptionClient();
  if (!db) return { ok: false, error: accessError } as const;
  const key = keySchema.safeParse(input);
  if (!key.success) return invalid;
  const [session, bookings, events] = await Promise.all([
    db.from("experience_sessions").select("title,start_time,capacity,cancelled_at").match(key.data).not("cancelled_at", "is", null).maybeSingle(),
    db.from("experience_bookings").select(`${key.data.experience === "pizza" ? pizzaColumns : key.data.experience === "wine" ? wineColumns : bookingColumns},cancelled_at`).match(key.data).not("cancelled_at", "is", null).order("cancelled_at").returns<(ExperienceBooking & { cancelled_at: string })[]>(),
    db.from("h5b_experience_events").select("id,event,occurred_at,previous_state,next_state").eq("experience", key.data.experience).or(`day.eq.${key.data.day},target_day.eq.${key.data.day}`).order("occurred_at"),
  ]);
  if (session.error || bookings.error || events.error) return { ok: false, error: "Não foi possível consultar o histórico." } as const;
  return { ok: true, session: session.data, bookings: bookings.data, events: events.data } as const;
}

export async function savePizzaCapacity(day: unknown, value: unknown) {
  return saveDailyCapacity("pizza", day, value);
}

export async function saveWineCapacity(day: unknown, value: unknown) {
  return saveDailyCapacity("wine", day, value);
}

export async function editExperienceDetails(experience: "wine" | "pizza", day: unknown, details: unknown) {
  const db = await receptionClient();
  if (!db) return { ok: false, error: accessError } as const;
  const date = z.string().date().safeParse(day);
  const setup = setupSchema.safeParse(details);
  if ((experience !== "wine" && experience !== "pizza") || !date.success || !setup.success) return invalid;

  const { data, error } = await db.from("experience_sessions")
    .update(setup.data)
    .match({ experience, day: date.data })
    .select("title,start_time")
    .maybeSingle<ExperienceSession>();
  return error || !data
    ? { ok: false, error: "Não foi possível salvar os dados da experiência." } as const
    : { ok: true, session: data } as const;
}

async function saveDailyCapacity(experience: "wine" | "pizza", day: unknown, value: unknown) {
  const db = await receptionClient();
  if (!db) return { ok: false, error: accessError } as const;
  const date = z.string().date().safeParse(day);
  const capacity = z.number().int().min(1).max(PIZZA_MAX_ROWS).safeParse(value);
  if (!date.success || !capacity.success) return invalid;

  const { error } = await db.from(experience === "pizza" ? "pizza_daily_capacity" : "wine_daily_capacity")
    .upsert({ day: date.data, capacity: capacity.data }, { onConflict: "day" });
  return error
    ? { ok: false, error: "Não foi possível salvar a capacidade." } as const
    : { ok: true, capacity: capacity.data } as const;
}

export async function setupExperience(input: unknown, details: unknown) {
  const db = await receptionClient();
  if (!db) return { ok: false, error: accessError } as const;
  const key = keySchema.safeParse(input);
  const setup = setupSchema.safeParse(details);
  if (!key.success || !setup.success) return invalid;

  const { error } = await db.from("experience_sessions").upsert(
    { ...key.data, ...setup.data },
    { onConflict: "experience,day", ignoreDuplicates: true }
  );
  if (error) return { ok: false, error: "Não foi possível definir a experiência." } as const;
  return loadExperience(key.data);
}

export async function editCinemaSession(input: unknown, details: unknown, previous: unknown) {
  const db = await receptionClient();
  if (!db) return { ok: false, error: accessError } as const;
  const key = keySchema.safeParse(input);
  const setup = setupSchema.safeParse(details);
  const original = setupSchema.safeParse(previous);
  if (!key.success || key.data.experience !== "cinema" || !setup.success || !original.success) {
    return invalid;
  }

  const { data, error } = await db.from("experience_sessions")
    .update(setup.data)
    .match({ ...key.data, ...original.data })
    .select("title,start_time")
    .returns<ExperienceSession[]>();
  if (error) return { ok: false, error: "Não foi possível editar a sessão de cinema." } as const;
  const [session] = data;
  return session ? { ok: true, session } as const : conflict;
}

export async function saveExperienceBooking(input: unknown, details: unknown) {
  const db = await receptionClient();
  if (!db) return { ok: false, error: accessError } as const;
  const key = lineSchema.safeParse(input);
  const booking = bookingSchema.safeParse(details);
  if (!key.success || !booking.success) return invalid;
  const { experience, day } = key.data;
  const { customer, apartment, name, pax, adults, children, notes, revision } = booking.data;
  if (customer === "guest" && !isAllowedApartmentNumber(apartment ?? "")) {
    return { ok: false, error: "Selecione um apartamento válido." } as const;
  }
  if (experience === "cinema" && customer !== "guest") return invalid;
  if ((experience === "wine" || experience === "cinema") && !pax) return invalid;
  if (experience === "pizza" && (adults === undefined || children === undefined || adults + children === 0)) {
    return { ok: false, error: "Informe ao menos um adulto ou uma criança." } as const;
  }
  const hasContactDetails = experience === "pizza" || (experience === "wine" && customer === "external");
  const phone = hasContactDetails && booking.data.phone ? normalizePhone(booking.data.phone) : null;
  if (hasContactDetails && booking.data.phone && !phone) {
    return { ok: false, error: "Celular inválido. Informe o DDD brasileiro ou use + e o código do país." } as const;
  }

  const price = booking.data.price?.replace(/^R\$\s*/, "");
  if (experience === "pizza" && price !== undefined && !/^\d{1,7}(?:,\d{1,2})?$/.test(price) &&
      !/^\d{1,3}(?:\.\d{3}){1,2},\d{2}$/.test(price)) {
    return { ok: false, error: "Informe um valor válido, como R$ 189,00." } as const;
  }
  const priceCents = price === undefined
    ? PIZZA_DEFAULT_PRICE_CENTS
    : Math.round(Number(price.replace(/\./g, "").replace(",", ".")) * 100);

  if (experience === "pizza" && priceCents > 999999999) return invalid;

  if (experience !== "pizza") {
    const { data, error } = await db.from("experience_sessions").select("day").match({ experience, day }).is("cancelled_at", null).maybeSingle();
    if (error || !data) return { ok: false, error: "Defina a experiência antes de cadastrar uma reserva." } as const;
  }

  const values = {
    customer,
    apartment: customer === "guest" ? apartment : null,
    name,
    pax: experience === "wine" || experience === "cinema" ? pax : null,
    adults: experience === "pizza" ? adults : null,
    children: experience === "pizza" ? children : null,
    notes: experience !== "cinema" ? notes || null : null,
    ...(experience === "pizza" && {
      price_cents: priceCents,
      complimentary: booking.data.complimentary ?? false,
    }),
    ...((experience === "wine" || experience === "pizza") && {
      numbers: hasContactDetails ? booking.data.numbers || null : null,
      phone,
    }),
    revision: randomUUID(),
  };
  const table = db.from("experience_bookings");
  const mutation = revision
    ? table.update(values).match({ ...key.data, revision })
    : table.insert({ ...key.data, ...values });
  const { data, error } = await mutation.select(key.data.experience === "pizza" ? pizzaColumns : key.data.experience === "wine" ? wineColumns : bookingColumns)
    .returns<ExperienceBooking[]>();
  if (error?.code === "23505") return conflict;
  if (error?.code === "23514" && experience === "cinema") return { ok: false, error: "Inscrição recusada: verifique a capacidade e a situação da sessão." } as const;
  if (error) return { ok: false, error: "Não foi possível salvar a reserva." } as const;
  const [saved] = data;
  if (!saved) return conflict;
  return { ok: true, booking: saved } as const;
}

export async function deleteExperienceBooking(input: unknown, revision: unknown) {
  const db = await receptionClient();
  if (!db) return { ok: false, error: accessError } as const;
  const key = lineSchema.safeParse(input);
  const version = z.string().uuid().safeParse(revision);
  if (!key.success || !version.success) return invalid;
  const { data, error } = await db.rpc("h5b_cancel_booking", {
    kind: key.data.experience, booking_day: key.data.day,
    booking_line: key.data.line, expected_revision: version.data,
  });
  if (error) return { ok: false, error: "Não foi possível cancelar a reserva." } as const;
  if (!data) return conflict;
  return { ok: true } as const;
}

export async function moveExperience(input: unknown, target: unknown) {
  const db = await receptionClient();
  if (!db) return { ok: false, error: accessError } as const;
  const key = keySchema.safeParse(input);
  const date = z.string().date().safeParse(target);
  if (!key.success || !date.success || key.data.day === date.data) return invalid;
  const { data, error } = await db.rpc("move_experience", {
    kind: key.data.experience, source_day: key.data.day, target_day: date.data,
  });
  if (error) return { ok: false, error: "Não foi possível alterar a data." } as const;
  if (!data) return { ok: false, error: "A data de destino já tem dados ou a sessão original mudou." } as const;
  return { ok: true } as const;
}

export async function deleteExperience(input: unknown) {
  const db = await receptionClient();
  if (!db) return { ok: false, error: accessError } as const;
  const key = keySchema.safeParse(input);
  if (!key.success) return invalid;

  const { data, error } = await db.rpc("delete_experience", {
    kind: key.data.experience,
    session_day: key.data.day,
  });
  if (error) return { ok: false, error: "Não foi possível apagar a experiência." } as const;
  if (!data) return { ok: false, error: "A experiência já foi removida ou mudou de data." } as const;
  return { ok: true } as const;
}

export async function reopenExperience(input: unknown) {
  const db = await receptionClient();
  if (!db) return { ok: false, error: accessError } as const;
  const key = keySchema.safeParse(input);
  if (!key.success || key.data.experience === "cinema") return invalid;
  const { data, error } = await db.rpc("h5b_reopen_experience", { kind: key.data.experience, session_day: key.data.day });
  if (error || !data) return { ok: false, error: "Não foi possível reabrir a experiência; atualize a planilha." } as const;
  return { ok: true } as const;
}
