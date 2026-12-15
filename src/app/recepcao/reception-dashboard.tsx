"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { experiences, type Experience } from "@/lib/experiences";
import { ExperienceSheet } from "./experience-sheet";
import { ExperienceCalendar } from "./experience-calendar";
import { nextExperienceDay } from "@/app/actions/experiences";
import { ReservationDateDialog } from "./reservation-date-dialog";
import {
  Bell,
  CalendarDays,
  CircleCheck,
  ConciergeBell,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  LogOut,
  RefreshCw,
  Smartphone,
  Trash2,
} from "lucide-react";

import {
  createReceptionReservation,
  cancelReservation,
  getReservationDaySummary,
  getReservationsForDate,
  loginReception,
  logoutReception,
  setSlotBlocked,
  updateReservationGuestName,
  updateReservationNotes,
  updateReservationGuestWhatsapp,
} from "@/app/actions/reservations";
import { guestWhatsappOptionalSchema } from "@/lib/booking-zod";
import { formatPhoneDisplay, PHONE_HINT } from "@/lib/phone";
import { toUpperText } from "@/lib/text-case";
import { generateStayToken } from "@/app/actions/stays";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { receptionSlotOrder, slotStartLabel } from "@/lib/reservation-grid";
import {
  NewReservationBanner,
  useNewReservationAlerts,
  SoundToggleButton,
} from "@/app/recepcao/new-reservation-alerts";
import { HistoryButton } from "@/app/recepcao/history-dialog";
import { formatEventDateTime } from "@/lib/reservation-history";
import type { NewReservationItem } from "@/lib/new-reservations";
import {
  SLOT_BLOCK_LABEL,
  SLOT_BLOCK_MESSAGE,
  isSlotEnded,
  slotBlockReason,
} from "@/lib/slot-availability";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ReceptionWaActions } from "@/components/reception-wa-actions";
import { ALLOWED_APARTMENT_NUMBERS } from "@/lib/apartment-codes";
import { hotelCalendarDate } from "@/lib/hotel-time";
import {
  normalizeSlotStart,
  slotLabel,
  receptionSlotStartsFor,
  slotStartsFor,
  type Facility,
  type ReservationRow,
} from "@/lib/reservations";

const GUEST_ACCESS_WELCOME_TEXT =
  "Sejam bem-vindos ao Valle D'incanto! Para sua melhor experiência, segue o link para agendamentos da piscina e academia:";

function guestAccessClipText(link: string): string {
  return `${GUEST_ACCESS_WELCOME_TEXT}\n\nlink:\n${link}`;
}

function fromYmd(localYmd: string): Date {
  const [y, m, d] = localYmd.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

const formatWhatsappDisplay = formatPhoneDisplay;

/**
 * Células editáveis da planilha em telas largas: texto puro, sem caixa ao redor.
 * A caixa só aparece ao passar o mouse (fundo suave) e ao editar (foco). Abaixo de lg (cartões
 * no celular) os campos continuam com borda, para o toque.
 */
const PLAIN_CELL =
  "lg:h-8 lg:w-auto lg:-mx-2 lg:border-transparent lg:bg-transparent lg:px-2 lg:shadow-none lg:hover:bg-muted/50 lg:focus-visible:bg-background";

function ReceptionGuestWhatsappCell({
  row,
  onSaved,
}: {
  row: ReservationRow;
  onSaved: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(() => {
    const raw = row.guest_whatsapp?.replace(/\D/g, "") ?? "";
    if (!raw) return "";
    const disp = formatWhatsappDisplay(row.guest_whatsapp);
    return disp !== "—" ? disp : raw;
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (inputRef.current === document.activeElement) return;
    const raw = row.guest_whatsapp?.replace(/\D/g, "") ?? "";
    if (!raw) {
      setValue("");
      return;
    }
    const disp = formatWhatsappDisplay(row.guest_whatsapp);
    setValue(disp !== "—" ? disp : raw);
  }, [row.id, row.guest_whatsapp]);

  async function commit() {
    const parsed = guestWhatsappOptionalSchema.safeParse(value);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message);
      setValue(row.guest_whatsapp ? formatWhatsappDisplay(row.guest_whatsapp) : "");
      return;
    }
    if (value.trim() === (row.guest_whatsapp ? formatWhatsappDisplay(row.guest_whatsapp) : "")) return;
    setSaving(true);
    try {
      const r = await updateReservationGuestWhatsapp(
        row.id,
        parsed.data
      );
      if (!r.ok) {
        toast.error(r.error);
        setValue(
          row.guest_whatsapp ? formatWhatsappDisplay(row.guest_whatsapp) : ""
        );
        return;
      }
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Input
      ref={inputRef}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      className={cn("h-9 w-full min-w-0 border-border bg-white font-mono text-xs", PLAIN_CELL)}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => void commit()}
      disabled={saving}
      placeholder="DDD ou + país"
      title={PHONE_HINT}
      aria-label="WhatsApp do hóspede"
    />
  );
}

function ReceptionGuestNameCell({
  row,
  onSaved,
}: {
  row: ReservationRow;
  onSaved: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(row.guest_name ?? "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (inputRef.current === document.activeElement) return;
    setValue(row.guest_name ?? "");
  }, [row.id, row.guest_name]);

  async function commit() {
    const next = value.trim();
    const prev = (row.guest_name ?? "").trim();
    if (next === prev) return;
    setSaving(true);
    try {
      const r = await updateReservationGuestName(
        row.id,
        next.length ? next : null
      );
      if (!r.ok) {
        toast.error(r.error);
        setValue(row.guest_name ?? "");
        return;
      }
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Input
      ref={inputRef}
      className={cn("h-9 w-full min-w-0 border-border bg-white text-sm", PLAIN_CELL, "lg:font-semibold")}
      value={value}
      onChange={(e) => setValue(toUpperText(e.target.value))}
      onBlur={() => void commit()}
      disabled={saving}
      placeholder="Nome"
      aria-label="Nome do hóspede"
      maxLength={200}
    />
  );
}

function ReceptionNotesCell({
  row,
  onSaved,
}: {
  row: ReservationRow;
  onSaved: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(row.notes ?? "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (inputRef.current === document.activeElement) return;
    setValue(row.notes ?? "");
  }, [row.id, row.notes]);

  async function commit() {
    const next = value.trim();
    const prev = (row.notes ?? "").trim();
    if (next === prev) return;
    setSaving(true);
    try {
      const r = await updateReservationNotes(
        row.id,
        next.length ? next : null
      );
      if (!r.ok) {
        toast.error(r.error);
        setValue(row.notes ?? "");
        return;
      }
      onSaved();
    } catch {
      toast.error("Não foi possível salvar as observações. Tente novamente.");
      setValue(row.notes ?? "");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Input
      ref={inputRef}
      className={cn("h-9 w-full min-w-0 border-border bg-white text-sm", PLAIN_CELL)}
      title={value || "Observações"}
      value={value}
      onChange={(e) => setValue(toUpperText(e.target.value))}
      onBlur={() => void commit()}
      disabled={saving}
      placeholder="Observações"
      aria-label="Observações da reserva"
      maxLength={2000}
    />
  );
}

/** Colunas da grade em telas largas (xl+). Abaixo disso cada reserva vira um cartão. */
const GRID_TEMPLATE =
  "lg:grid-cols-[3.75rem_5.5rem_minmax(0,1fr)_minmax(0,1.4fr)_9.5rem_5.5rem_2rem_2rem]";
const GRID = `lg:grid lg:items-center lg:gap-x-2 ${GRID_TEMPLATE}`;

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="mb-0.5 block text-xs text-muted-foreground lg:hidden">
      {children}
    </span>
  );
}

/** Horário sem reserva: só a hora, numa linha compacta (a planilha mostra o dia inteiro, uma linha por hora). */
/** Altura única das linhas da planilha em telas largas (livres e reservadas ficam iguais). */
const ROW_HEIGHT = "lg:h-14";

/** Campo vazio e desativado, só para mostrar onde os dados aparecem numa linha livre. */
function GhostField({ placeholder }: { placeholder: string }) {
  return (
    <Input
      disabled
      tabIndex={-1}
      aria-hidden
      placeholder={placeholder}
      className="hidden h-8 w-auto -mx-2 min-w-0 border-transparent bg-transparent px-2 text-sm shadow-none opacity-50 lg:block"
    />
  );
}

/** Cadeado do horário: aberto = livre (clique bloqueia); fechado = bloqueado (clique libera). */
function BlockButton({
  blocked,
  disabled = false,
  title,
  onClick,
  className,
}: {
  blocked: boolean;
  disabled?: boolean;
  title: string;
  onClick: () => void;
  className?: string;
}) {
  const Icon = blocked ? Lock : LockOpen;
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={disabled}
      title={title}
      aria-label={title}
      aria-pressed={blocked}
      className={cn(
        "size-9 border-0 bg-transparent p-0 shadow-none hover:bg-transparent lg:size-8",
        blocked
          ? "text-charcoal hover:text-charcoal/70"
          : "text-muted-foreground hover:text-foreground",
        className
      )}
      onClick={onClick}
    >
      <Icon className="size-4" aria-hidden />
    </Button>
  );
}

/** Ícones de mensagem e lixeira sem função (linha livre ou bloqueada): mesmos ícones, em cinza claro. */
function InertIcon({
  icon: Icon,
  className,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "hidden size-8 items-center justify-center text-muted-foreground/40 lg:flex",
        className
      )}
    >
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

function InertWaIcons() {
  return (
    <span className="hidden items-center justify-end gap-2 lg:flex" aria-hidden>
      <InertIcon icon={CircleCheck} />
      <InertIcon icon={Bell} />
    </span>
  );
}

function EmptySlotRow({
  slot,
  past,
  onReserve,
  onBlock,
}: {
  slot: string;
  past: boolean;
  onReserve: () => void;
  onBlock: () => void;
}) {
  return (
    <li
      className={cn(
        "flex items-center rounded-md border border-dashed px-3 py-1 text-sm tabular-nums",
        "lg:rounded-none lg:border-0 lg:border-b lg:border-solid lg:border-border/60 lg:px-3 lg:py-2 lg:text-base",
        ROW_HEIGHT,
        GRID,
        past ? "border-border/50 bg-muted/40 text-muted-foreground" : "cursor-pointer border-border/70 hover:bg-muted/30"
      )}
      onClick={(event) => {
        if (!past && !(event.target instanceof Element && event.target.closest("button"))) {
          onReserve();
        }
      }}
    >
      {past ? <span className="whitespace-nowrap font-medium lg:w-auto">
        {slotStartLabel(slot)}
      </span> : (
        <button
          type="button"
          className="whitespace-nowrap text-left font-medium"
          aria-label={`Reservar às ${slotStartLabel(slot)}`}
          onClick={onReserve}
        >
          {slotStartLabel(slot)}
        </button>
      )}
      <span className="hidden lg:block" aria-hidden />
      <GhostField placeholder="Hóspede" />
      <GhostField placeholder="Observações" />
      <GhostField placeholder="WhatsApp" />
      <InertWaIcons />
      <BlockButton
        blocked={false}
        title="Bloquear horário"
        onClick={onBlock}
        className="ml-auto lg:ml-0"
      />
      <InertIcon icon={Trash2} />
    </li>
  );
}

function BlockedSlotRow({
  slot,
  onUnblock,
}: {
  slot: string;
  onUnblock: () => void;
}) {
  return (
    <li
      data-testid="blocked-row"
      className={cn(
        "flex items-center rounded-md border border-border/70 bg-muted/60 px-3 py-1 text-sm tabular-nums",
        "lg:rounded-none lg:border-0 lg:border-b lg:border-solid lg:border-border/60 lg:px-3 lg:py-2 lg:text-base",
        ROW_HEIGHT,
        GRID
      )}
    >
      <span className="whitespace-nowrap font-medium lg:w-auto">
        {slotStartLabel(slot)}
      </span>
      <span className="hidden lg:block" aria-hidden />
      <span className="ml-3 flex min-w-0 items-center gap-2 text-sm font-medium text-charcoal lg:col-span-3 lg:ml-0">
        <Lock className="size-4 shrink-0" aria-hidden />
        Horário bloqueado
      </span>
      <InertWaIcons />
      <BlockButton
        blocked
        title="Liberar horário"
        onClick={onUnblock}
        className="ml-auto lg:ml-0"
      />
      <InertIcon icon={Trash2} />
    </li>
  );
}

function ReservationSlotRow({
  slot,
  row,
  onChanged,
  onAskCancel,
  history = false,
}: {
  slot: string;
  row: ReservationRow;
  onChanged: () => void;
  onAskCancel: (id: string) => void;
  /** Dia anterior a hoje: mostra a situação "alterada" (o hóspede trocou o horário). */
  history?: boolean;
}) {
  const label = slotStartLabel(slot);

  return (
    <li
      className={cn(
        "space-y-2 rounded-lg border border-border bg-card p-3 shadow-sm",
        "lg:space-y-0 lg:rounded-none lg:border-0 lg:border-b lg:border-border/60 lg:bg-transparent lg:px-3 lg:py-2 lg:shadow-none",
        ROW_HEIGHT,
        GRID
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 lg:contents">
        <span className="order-1 whitespace-nowrap font-medium tabular-nums lg:order-1">
          {label}
        </span>
        <span className="order-3 flex basis-full items-center gap-2 sm:order-2 sm:basis-auto lg:order-2">
          {row.created_by === "reception" ? (
            <ConciergeBell
              className="size-4 shrink-0 text-muted-foreground"
              aria-label="Reserva feita pela recepção"
              role="img"
            />
          ) : (
            <Smartphone
              className="size-4 shrink-0 text-muted-foreground"
              aria-label="Reserva feita pelo hóspede"
              role="img"
            />
          )}
          <span className="font-mono text-base lg:text-lg">
            <span className="font-sans text-sm text-muted-foreground lg:hidden">
              Apto{" "}
            </span>
            {row.apartment_number}
          </span>
          {history && row.guest_rescheduled_at ? (
            <RefreshCw
              className="size-3.5 shrink-0 text-muted-foreground"
              aria-label="Horário alterado pelo hóspede"
              role="img"
            />
          ) : null}
        </span>
        <BlockButton
          blocked={false}
          disabled
          title="Para bloquear, cancele a reserva antes"
          onClick={() => undefined}
          className="order-2 ml-auto disabled:opacity-40 sm:order-3 lg:order-7 lg:ml-0"
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="order-2 size-9 p-0 text-muted-foreground hover:bg-transparent hover:text-destructive sm:order-3 lg:order-8 lg:ml-0 lg:size-8"
          onClick={() => onAskCancel(row.id)}
          title="Cancelar reserva"
        >
          <Trash2 className="size-4" />
          <span className="sr-only">Cancelar</span>
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.5fr)] lg:contents">
        <div className="order-1 min-w-0 lg:order-3">
          <FieldLabel>Hóspede</FieldLabel>
          <ReceptionGuestNameCell row={row} onSaved={onChanged} />
        </div>
        <div className="order-3 col-span-2 min-w-0 sm:col-span-1 lg:order-4">
          <FieldLabel>Observações</FieldLabel>
          <ReceptionNotesCell row={row} onSaved={onChanged} />
        </div>
        <div className="order-2 min-w-0 lg:order-5">
          <FieldLabel>WhatsApp</FieldLabel>
          <ReceptionGuestWhatsappCell row={row} onSaved={onChanged} />
        </div>
      </div>
      <div className="lg:order-6">
        <ReceptionWaActions row={row} onUpdated={onChanged} />
      </div>
    </li>
  );
}

/** "11/11 14:20" a partir de um instante ISO (fuso do hotel). */
function shortWhen(iso: string): string {
  const [date, time] = formatEventDateTime(iso).split(", ");
  return date && time ? `${date.slice(0, 5)} ${time}` : "";
}

/** Reserva cancelada de um dia passado: só leitura (cancelar não apaga nada; fica no histórico). */
function CancelledSlotRow({ slot, row }: { slot: string; row: ReservationRow }) {
  return (
    <li
      data-testid="cancelled-row"
      className={cn(
        "space-y-1 rounded-lg border border-dashed border-border/70 bg-muted/30 p-3 text-sm text-muted-foreground",
        "lg:space-y-0 lg:rounded-none lg:border-0 lg:border-b lg:border-solid lg:border-border/60 lg:bg-transparent lg:px-3 lg:py-2",
        ROW_HEIGHT,
        GRID
      )}
    >
      <span className="whitespace-nowrap font-medium tabular-nums">{slotStartLabel(slot)}</span>
      <span className="flex items-center gap-2">
        {row.created_by === "reception" ? (
          <ConciergeBell className="size-4 shrink-0" aria-label="Reserva feita pela recepção" role="img" />
        ) : (
          <Smartphone className="size-4 shrink-0" aria-label="Reserva feita pelo hóspede" role="img" />
        )}
        <span className="font-mono">{row.apartment_number}</span>
      </span>
      <span className="min-w-0 truncate" title={row.guest_name ?? undefined}>
        {row.guest_name || "—"}
      </span>
      <span className="min-w-0 truncate" title={row.notes ?? undefined}>
        {row.notes || "—"}
      </span>
      <span className="min-w-0 truncate font-mono">{row.guest_whatsapp || "—"}</span>
      <span className="text-xs leading-tight lg:col-span-3">
        <span className="block font-semibold text-charcoal">Cancelada</span>
        <span className="block whitespace-nowrap text-[11px]">
          {row.cancelled_by === "guest" ? "Hóspede" : "Recepção"}
          {row.cancelled_at ? ` · ${shortWhen(row.cancelled_at)}` : ""}
        </span>
      </span>
    </li>
  );
}

type Props = { initialAuthed: boolean };

export function ReceptionDashboard({ initialAuthed }: Props) {
  const router = useRouter();
  const [authed, setAuthed] = useState(initialAuthed);

  useEffect(() => {
    setAuthed(initialAuthed);
  }, [initialAuthed]);
  const gridMountedRef = useRef(true);
  const gridRequestRef = useRef(0);
  useEffect(() => {
    gridMountedRef.current = true;
    return () => {
      gridMountedRef.current = false;
      gridRequestRef.current += 1;
    };
  }, []);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);

  const todayStr = useMemo(() => hotelCalendarDate(), []);
  const [facility, setFacility] = useState<Facility>("pool");
  const [experience, setExperience] = useState<Experience | null>(null);
  // A recepção vê (e pode reservar) também os horário de uso compartilhado da piscina (09h).
  const slotList = useMemo(
    () => [...receptionSlotStartsFor(facility)],
    [facility]
  );

  const [dateStr, setDateStr] = useState(todayStr);
  const gridSelectionRef = useRef({ facility, dateStr });
  useLayoutEffect(() => {
    gridSelectionRef.current = { facility, dateStr };
  }, [facility, dateStr]);
  const [rows, setRows] = useState<ReservationRow[]>([]);
  /** Canceladas do dia (só vêm em datas anteriores a hoje). */
  const [cancelledRows, setCancelledRows] = useState<ReservationRow[]>([]);
  /** Horários (HH:MM:SS) bloqueados pela recepção no dia/instalação em tela. */
  const [blockedSlots, setBlockedSlots] = useState<Set<string>>(new Set());
  /** Dia e instalação a que `rows` se refere (evita misturar dados de outra instalação). */
  const [rowsKey, setRowsKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [newApt, setNewApt] = useState("");
  const [newReservationDate, setNewReservationDate] = useState(todayStr);
  const [newSlot, setNewSlot] = useState<string>(slotStartsFor("pool")[0] ?? "13:00:00");
  const [newGuestName, setNewGuestName] = useState("");
  const [newWhatsapp, setNewWhatsapp] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [creating, setCreating] = useState(false);
  /** Trava imediata contra duplo clique em "Registrar reserva". */
  const creatingRef = useRef(false);
  const [formOccupiedSlots, setFormOccupiedSlots] = useState<Set<string>>(
    () => new Set()
  );
  const [formBookedApts, setFormBookedApts] = useState<Set<string>>(
    () => new Set()
  );
  const [formSummaryLoading, setFormSummaryLoading] = useState(false);
  /** Diferença entre o relógio do servidor e o deste aparelho. */
  const [serverSkewMs, setServerSkewMs] = useState(0);
  const [minuteTick, setMinuteTick] = useState(0);
  /** O usuário escolheu o horário à mão: nunca trocar sozinho por baixo dele. */
  const slotPickedByUserRef = useRef(false);
  const summaryReqRef = useRef(0);

  const [guestAccessApt, setGuestAccessApt] = useState("");
  const [guestAccessCheckout, setGuestAccessCheckout] = useState(todayStr);
  const [guestAccessLoading, setGuestAccessLoading] = useState(false);
  const [guestAccessUrl, setGuestAccessUrl] = useState<string | null>(null);
  const [pendingReservation, setPendingReservation] = useState<{ day: string; slot: string; facility: Facility }>();
  const [activeFormModal, setActiveFormModal] = useState<"reservation" | "access" | null>(null);

  useEffect(() => {
    let intervalId: number | undefined;
    const tick = () => setMinuteTick((n) => n + 1);
    const msToNextMinute = 60_000 - (Date.now() % 60_000);
    const timeoutId = window.setTimeout(() => {
      tick();
      intervalId = window.setInterval(tick, 60_000);
    }, msToNextMinute);
    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    const first = slotStartsFor(facility)[0];
    if (first) setNewSlot(first);
  }, [facility]);

  const refreshFormSummary = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;
      const req = ++summaryReqRef.current;
      if (!silent) setFormSummaryLoading(true);
      try {
        const r = await getReservationDaySummary(newReservationDate, facility);
        if (req !== summaryReqRef.current) return; // resposta de uma consulta antiga
        if (!r.ok) {
          if (!silent) {
            setFormOccupiedSlots(new Set());
            setFormBookedApts(new Set());
          }
          return;
        }
        setServerSkewMs(r.serverNowMs - Date.now());
        setFormOccupiedSlots(
          new Set(r.occupiedSlots.map((s) => normalizeSlotStart(s)))
        );
        setFormBookedApts(new Set(r.apartmentsBooked));
      } catch {
        // Falha de rede numa atualização em segundo plano: mantém o que já está na tela.
      } finally {
        if (req === summaryReqRef.current) setFormSummaryLoading(false);
      }
    },
    [newReservationDate, facility]
  );

  // Ocupação do formulário: ao abrir, a cada 20 s e ao voltar para a aba (outro usuário pode ter reservado).
  useEffect(() => {
    if (!authed) return;
    void refreshFormSummary();
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshFormSummary({ silent: true });
      }
    };
    const id = window.setInterval(refreshIfVisible, 20_000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    window.addEventListener("focus", refreshIfVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.removeEventListener("focus", refreshIfVisible);
    };
  }, [authed, refreshFormSummary]);

  const dayInputRef = useRef<HTMLInputElement>(null);
  const sheetRequest = useRef(0);
  const [experienceCalendarOpen, setExperienceCalendarOpen] = useState(false);
  function selectExperienceDay(day: string) {
    if (!day || !experience) return;
    setDateStr(day);
  }

  function openDayPicker() {
    const el = dayInputRef.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
    }
  }
  /** "Quarta-feira | 11/11/2026" */
  const dayLabel = (() => {
    const d = fromYmd(dateStr);
    const wd = format(d, "EEEE", { locale: ptBR });
    return `${wd.charAt(0).toUpperCase()}${wd.slice(1)} | ${format(d, "dd/MM/yyyy")}`;
  })();

  const bySlot = useMemo(() => {
    const m = new Map<string, ReservationRow>();
    for (const r of rows) {
      m.set(normalizeSlotStart(String(r.slot_start)), r);
    }
    return m;
  }, [rows]);

  const cancelledBySlot = useMemo(() => {
    const m = new Map<string, ReservationRow[]>();
    for (const r of cancelledRows) {
      const k = normalizeSlotStart(String(r.slot_start));
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    return m;
  }, [cancelledRows]);

  const load = useCallback(
    async (
      dateOverride?: string,
      options?: { silent?: boolean }
    ) => {
      const ymd = dateOverride ?? dateStr;
      const requestId = ++gridRequestRef.current;
      const requestFacility = facility;
      const silent = options?.silent ?? false;
      if (!silent) setLoading(true);
      try {
        const r = await getReservationsForDate(ymd, facility);
        if (
          !gridMountedRef.current ||
          requestId !== gridRequestRef.current ||
          requestFacility !== gridSelectionRef.current.facility ||
          ymd !== gridSelectionRef.current.dateStr
        ) return;
        if (!r.ok) {
          if (r.unauthorized) {
            setAuthed(false);
            toast.error(r.error);
            return;
          }
          if (!silent) toast.error(r.error);
          return;
        }
        setRows(r.rows);
        setCancelledRows(r.cancelled);
        setBlockedSlots(new Set(r.blocked.map((x) => normalizeSlotStart(x))));
        setRowsKey(`${ymd}|${facility}`);
      } catch {
        if (gridMountedRef.current && requestId === gridRequestRef.current && !silent) {
          toast.error("Falha de rede ao carregar reservas.");
        }
      } finally {
        if (gridMountedRef.current && requestId === gridRequestRef.current && !silent) {
          setLoading(false);
        }
      }
    },
    [dateStr, facility]
  );

  useEffect(() => {
    if (!authed) return;
    void load();
  }, [authed, load]);

  const pauseGridPollRef = useRef(false);
  pauseGridPollRef.current =
    pendingDelete !== null || deleting || loading;

  useEffect(() => {
    if (!authed) return;
    const refreshIfVisible = () => {
      if (pauseGridPollRef.current) return;
      if (document.visibilityState !== "visible") return;
      void load(undefined, { silent: true });
    };
    const id = window.setInterval(refreshIfVisible, 30_000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [authed, load]);

  async function onLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoggingIn(true);
    try {
      const r = await loginReception(password);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setPassword("");
      setAuthed(true);
      setDateStr(hotelCalendarDate());
      router.refresh();
      toast.success("Acesso liberado.");
    } catch {
      toast.error("Não foi possível validar a senha. Tente de novo.");
    } finally {
      setLoggingIn(false);
    }
  }

  const onHistoryUnauthorized = useCallback((message: string) => {
    setAuthed(false);
    toast.error(message);
  }, []);

  async function onLogout() {
    await logoutReception();
    setAuthed(false);
    setRows([]);
    setCancelledRows([]);
    setBlockedSlots(new Set());
    router.refresh();
    toast.message("Sessão encerrada.");
  }

  async function toggleBlock(slot: string, blocked: boolean) {
    try {
      const r = await setSlotBlocked({
        facility,
        reservationDate: dateStr,
        slotStart: slot,
        blocked,
      });
      if (!r.ok) {
        toast.error(r.error);
      } else {
        toast.success(blocked ? "Horário bloqueado." : "Horário liberado.");
      }
    } catch {
      toast.error("Falha de rede. Tente novamente.");
    }
    await Promise.all([load(), refreshFormSummary({ silent: true })]);
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const r = await cancelReservation(pendingDelete);
      setPendingDelete(null);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success("Reserva cancelada.");
      await Promise.all([load(), refreshFormSummary({ silent: true })]);
    } catch {
      toast.error("Falha ao cancelar. Tente novamente.");
    } finally {
      setDeleting(false);
    }
  }

  // Relógio do hotel: hora do servidor, atualizada a cada minuto.
  const nowMs = Date.now() + serverSkewMs;
  void minuteTick;
  const hotelToday = hotelCalendarDate(new Date(nowMs));
  /** Dia anterior a hoje: a grade também mostra as reservas canceladas (histórico). */
  const isHistoryDay = dateStr < hotelToday;

  // Aviso de novas reservas (qualquer dia/instalação): faixa, toast, som e contador no título da aba.
  const newReservationAlerts = useNewReservationAlerts({
    enabled: authed,
    todayYmd: hotelToday,
    onFresh: () => {
      void load(undefined, { silent: true });
      void refreshFormSummary({ silent: true });
    },
    onUnauthorized: () => {
      setAuthed(false);
      toast.error("Sessão da recepção expirada. Entre de novo.");
    },
  });
  async function selectSheet(tab: Facility | Experience) {
    const request = ++sheetRequest.current;
    if (tab === (experience ?? facility)) return;
    if (tab === "pool" || tab === "gym") {
      setDateStr(hotelToday);
      setExperience(null);
      setFacility(tab);
    } else {
      try {
        const result = await nextExperienceDay({ experience: tab, day: hotelToday });
        if (request !== sheetRequest.current) return;
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        setDateStr(result.day ?? hotelToday);
      } catch {
        if (request === sheetRequest.current) toast.error("Não foi possível consultar a próxima sessão.");
        return;
      }
      setExperience(tab);
    }
  }

  function viewNewReservation(item: NewReservationItem) {
    sheetRequest.current++;
    setExperience(null);
    setFacility(item.facility === "gym" ? "gym" : "pool");
    setDateStr(item.reservation_date);
  }

  // Ocupação = consulta do formulário + grade já carregada (a grade atualiza a cada 30 s e após cada ação).
  const formOccupied = useMemo(() => {
    const set = new Set(formOccupiedSlots);
    if (rowsKey === `${newReservationDate}|${facility}`) {
      for (const r of rows) set.add(normalizeSlotStart(String(r.slot_start)));
    }
    return set;
  }, [formOccupiedSlots, rows, rowsKey, newReservationDate, facility]);

  const reasonForSlot = (slot: string) =>
    slotBlockReason({
      facility,
      reservationDateYmd: newReservationDate,
      slotStart: slot,
      occupied: formOccupied,
      apartmentBooked: false,
      todayYmd: hotelToday,
      nowMs,
    });
  const slotReason = reasonForSlot(newSlot);
  const aptAlreadyBooked =
    Boolean(newApt) && formBookedApts.has(newApt.trim());
  const noFreeSlot = slotList.every((s) => reasonForSlot(s) !== null);

  // Pré-seleciona o primeiro horário livre (só enquanto o usuário não escolheu um).
  // Prefere os horários normais (o 1º livre do hóspede); o uso compartilhado só se não houver outro.
  const firstFreeSlot =
    slotStartsFor(facility).find((s) => reasonForSlot(s) === null) ??
    slotList.find((s) => reasonForSlot(s) === null);
  useEffect(() => {
    if (slotPickedByUserRef.current) return;
    if (slotReason === null) return;
    if (firstFreeSlot && firstFreeSlot !== newSlot) setNewSlot(firstFreeSlot);
  }, [slotReason, firstFreeSlot, newSlot]);

  async function onGenerateGuestAccess(e: React.FormEvent) {
    e.preventDefault();
    if (!guestAccessApt.trim()) {
      toast.error("Selecione o apartamento.");
      return;
    }
    setGuestAccessLoading(true);
    setGuestAccessUrl(null);
    try {
      const r = await generateStayToken({
        apartmentNumber: guestAccessApt,
        checkoutDate: guestAccessCheckout,
      });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      const url = `${window.location.origin}/?token=${encodeURIComponent(r.token)}`;
      setGuestAccessUrl(url);
      toast.success("Link gerado. Copie e envie ao hóspede.");
    } catch {
      toast.error("Falha ao gerar o link. Tente novamente.");
    } finally {
      setGuestAccessLoading(false);
    }
  }

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    if (creatingRef.current) return;
    if (!newApt.trim()) {
      toast.error("Selecione o apartamento.");
      return;
    }
    if (aptAlreadyBooked) {
      toast.error(
        "Este apartamento já tem reserva neste dia nesta instalação."
      );
      return;
    }
    if (slotReason) {
      toast.error(SLOT_BLOCK_MESSAGE[slotReason]);
      return;
    }
    const phone = guestWhatsappOptionalSchema.safeParse(newWhatsapp);
    if (!phone.success) {
      toast.error(phone.error.issues[0]?.message);
      return;
    }
    creatingRef.current = true;
    setCreating(true);
    try {
      const r = await createReceptionReservation({
        facility,
        apartmentNumber: newApt,
        reservationDate: newReservationDate,
        slotStart: newSlot,
        guestName: newGuestName.trim() ? newGuestName : undefined,
        guestWhatsapp: phone.data ?? undefined,
        notes: newNotes || undefined,
      });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success("Reserva criada.");
      setNewApt("");
      setNewGuestName("");
      setNewWhatsapp("");
      setNewNotes("");
      setActiveFormModal(null);
      await Promise.all([load(), refreshFormSummary({ silent: true })]);
    } catch {
      toast.error("Falha ao salvar. Verifique a conexão.");
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  }

  if (!authed) {
    return (
      <div className="flex min-h-dvh flex-col bg-background">
        <div className="mx-auto flex max-w-md flex-1 flex-col justify-center gap-6 p-6">
        <Image
          src="/logo-valle-dincanto.jpg"
          alt="Logo Valle D'Incanto"
          width={1024}
          height={364}
          className="mx-auto mb-2 h-auto w-full max-w-[min(100%,10rem)] object-contain sm:max-w-[11rem] md:max-w-[12rem]"
        />
        <Card className="border-border/80 shadow-sm">
          <CardHeader>
            <CardTitle className="font-serif text-lg text-charcoal">
              Acesso restrito
            </CardTitle>
            <CardDescription>Digite a senha da recepção.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onLogin} className="flex flex-col gap-4">
              <div className="space-y-2">
                <Label htmlFor="pw">Senha</Label>
                <div className="relative">
                  <Input
                    id="pw"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    className="border-border bg-white pr-12"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-full w-11 text-muted-foreground"
                    aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                    aria-controls="pw"
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((visible) => !visible)}
                  >
                    {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                  </Button>
                </div>
              </div>
              <Button type="submit" disabled={loggingIn} className="w-full">
                {loggingIn ? "Entrando…" : "Entrar"}
              </Button>
            </form>
          </CardContent>
        </Card>
        </div>
      </div>
    );
  }

  const sheetToolbar = (
    <div className={experience ? "flex flex-wrap items-center gap-2" : "mb-3 flex flex-wrap items-center justify-between gap-2"}>
      <div className="relative flex shrink-0 items-center gap-2">
        {experience ? <CalendarDays className="size-4" aria-hidden /> : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="size-9 p-0 lg:size-10"
          title="Escolher a data"
          aria-label="Escolher a data"
          onClick={openDayPicker}
        >
          <CalendarDays className="size-4" aria-hidden />
        </Button>
        )}
        <p
          className="whitespace-nowrap text-xs text-muted-foreground sm:text-sm lg:text-base"
          data-testid="day-label"
        >
          {dayLabel}
        </p>
        <Input
          ref={dayInputRef}
          id="day"
          type="date"
          value={dateStr}
          onChange={(e) => {
            if (experience) selectExperienceDay(e.target.value);
            else if (e.target.value) setDateStr(e.target.value);
          }}
          aria-label="Dia"
          tabIndex={-1}
          className="pointer-events-none absolute left-0 top-0 !h-px !w-px !min-w-0 !border-0 !p-0 opacity-0"
        />
      </div>
      {experience && (
        <Button type="button" variant="outline" size="sm" onClick={() => setExperienceCalendarOpen(true)}>
          Consultar data
        </Button>
      )}
      {!experience && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="ml-auto h-9 lg:h-10"
          onClick={() => {
            setGuestAccessUrl(null);
            setActiveFormModal("access");
          }}
        >
          Gerar acesso
        </Button>
      )}
    </div>
  );

  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto w-full max-w-5xl space-y-5 px-4 pb-8 pt-4 sm:space-y-6 sm:px-6 md:pt-6 lg:max-w-6xl lg:space-y-8 lg:px-8 lg:pb-10 xl:max-w-7xl 2xl:max-w-[min(100%-4rem,96rem)]">
        <header className="flex flex-col gap-4 border-b border-border pb-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
            <div className="min-w-0 space-y-3">
              <Image
                src="/logo-valle-dincanto.jpg"
                alt="Logo Valle D'Incanto"
                width={1024}
                height={364}
                className="block h-8 w-auto max-w-none object-contain object-left sm:h-9 md:h-10"
              />
              {/* O título não aparece na tela; fica só para leitores de tela. */}
              <h1 className="sr-only">Reservas</h1>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <SoundToggleButton alerts={newReservationAlerts} />
              <HistoryButton onUnauthorized={onHistoryUnauthorized} />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void onLogout()}
              >
                <LogOut className="size-4" />
                Sair
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-0 flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                className="lg:h-10 lg:px-4 lg:text-sm"
                variant={!experience && facility === "pool" ? "default" : "outline"}
                onClick={() => selectSheet("pool")}
              >
                Piscina
              </Button>
              <Button
                type="button"
                size="sm"
                className="lg:h-10 lg:px-4 lg:text-sm"
                variant={!experience && facility === "gym" ? "default" : "outline"}
                onClick={() => selectSheet("gym")}
              >
                Academia
              </Button>
              {(Object.keys(experiences) as Experience[]).map((activity) => (
                <Button
                  key={activity}
                  type="button"
                  size="sm"
                  className="lg:h-10 lg:px-4 lg:text-sm"
                  variant={experience === activity ? "default" : "outline"}
                  onClick={() => selectSheet(activity)}
                >
                  {experiences[activity].label}
                </Button>
              ))}
            </div>
          </div>
        </header>

        <NewReservationBanner
          alerts={newReservationAlerts}
          todayYmd={hotelToday}
          onView={viewNewReservation}
        />

        {experience ? (
          <>
            <ExperienceSheet key={`${experience}:${dateStr}`} experience={experience} day={dateStr} toolbar={sheetToolbar} onDayChange={selectExperienceDay} onDismissSetup={() => selectSheet("pool")} />
            <Dialog open={experienceCalendarOpen} onOpenChange={setExperienceCalendarOpen}>
              {experienceCalendarOpen && (
                <ExperienceCalendar experience={experience} day={dateStr} today={hotelToday} onSelect={(day) => {
                  setExperienceCalendarOpen(false);
                  selectExperienceDay(day);
                }} />
              )}
            </Dialog>
          </>
        ) : (
        <Card className="border-border/80 shadow-sm">
          <CardContent
            className="px-2 pb-2 pt-4 sm:px-6 sm:pb-6 sm:pt-6"
            role="region"
            aria-label="Grade de reservas do dia"
          >
            {sheetToolbar}
            <div
              className={cn(
                "hidden rounded-md bg-muted/50 px-3 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground",
                "lg:grid lg:items-center lg:gap-x-2",
                GRID_TEMPLATE
              )}
              aria-hidden
            >
              <span>Horário</span>
              <span>Apto</span>
              <span>Hóspede</span>
              <span>Observações</span>
              <span>WhatsApp</span>
              <span className="text-right">Mensagens</span>
              <span />
              <span />
            </div>
            <ul className="space-y-2 lg:space-y-0">
              {receptionSlotOrder(slotList).flatMap((slot) => {
                const key = normalizeSlotStart(slot);
                const row = bySlot.get(key);
                const gone = isHistoryDay ? (cancelledBySlot.get(key) ?? []) : [];
                const items = gone.map((g) => (
                  <CancelledSlotRow key={g.id} slot={slot} row={g} />
                ));
                if (row) {
                  return [
                    <ReservationSlotRow
                      key={slot}
                      slot={slot}
                      row={row}
                      history={isHistoryDay}
                      onChanged={() => void load()}
                      onAskCancel={setPendingDelete}
                    />,
                    ...items,
                  ];
                }
                if (blockedSlots.has(key)) {
                  return [
                    ...items,
                    <BlockedSlotRow
                      key={slot}
                      slot={slot}
                      onUnblock={() => void toggleBlock(slot, false)}
                    />,
                  ];
                }
                // Horário livre que já teve reserva cancelada: mostra o histórico no lugar da linha vazia.
                return items.length > 0
                  ? items
                  : [
                      <EmptySlotRow
                        key={slot}
                        slot={slot}
                        past={isHistoryDay || isSlotEnded(facility, dateStr, slot, hotelToday, nowMs)}
                        onReserve={() => {
                          setPendingReservation({ day: dateStr, slot, facility });
                        }}
                        onBlock={() => void toggleBlock(slot, true)}
                      />,
                    ];
              })}
            </ul>
          </CardContent>
        </Card>
        )}

      <ReservationDateDialog
        day={pendingReservation?.day}
        onCancel={() => setPendingReservation(undefined)}
        onConfirm={() => {
          const pending = pendingReservation;
          setPendingReservation(undefined);
          if (!pending || pending.day !== dateStr || pending.facility !== facility || experience ||
              isSlotEnded(facility, pending.day, pending.slot, hotelToday, Date.now())) return;
          slotPickedByUserRef.current = true;
          setNewReservationDate(pending.day);
          setNewSlot(pending.slot);
          setActiveFormModal("reservation");
        }}
      />

      <Dialog
        open={activeFormModal !== null}
        onOpenChange={(open) => {
          if (!open) setActiveFormModal(null);
        }}
      >
        <DialogContent className={activeFormModal === "reservation"
          ? "w-[calc(100%-1rem)] p-4 sm:max-w-lg sm:p-6"
          : "max-h-[90dvh] overflow-y-auto sm:max-w-sm"}>
          <DialogHeader className="pr-8">
            <DialogTitle className="font-serif text-charcoal">
              {activeFormModal === "reservation" ? <span className="sr-only">Cadastrar reserva</span> : "Gerar acesso hóspede"}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {activeFormModal === "reservation"
                ? "Preencha os dados para registrar uma reserva."
                : "Informe o apartamento e a data de check-out para gerar o acesso."}
            </DialogDescription>
          </DialogHeader>
          {activeFormModal === "access" ? (
            <Card className="border-border/80 shadow-sm">
              <CardContent className="space-y-4 px-4 sm:px-6 lg:px-8">
            <form
              onSubmit={(e) => void onGenerateGuestAccess(e)}
              className="grid gap-4 sm:grid-cols-2 lg:max-w-3xl"
            >
              <div className="space-y-2">
                <Label htmlFor="ga-apt">Apartamento</Label>
                <select
                  id="ga-apt"
                  required
                  className="border-input flex h-9 w-full rounded-md border border-border bg-white px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  value={guestAccessApt}
                  onChange={(e) => setGuestAccessApt(e.target.value)}
                >
                  <option value="">Selecione…</option>
                  {ALLOWED_APARTMENT_NUMBERS.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="ga-co">Check-out</Label>
                <Input
                  id="ga-co"
                  type="date"
                  min={todayStr}
                  className="border-border bg-white"
                  value={guestAccessCheckout}
                  onChange={(e) => setGuestAccessCheckout(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={guestAccessLoading}>
                  {guestAccessLoading ? "A gerar…" : "Gerar link"}
                </Button>
              </div>
            </form>
            {guestAccessUrl ? (
              <div className="space-y-3 rounded-md border border-border/80 bg-muted/30 p-3">
                <p className="text-sm leading-relaxed text-charcoal">
                  {GUEST_ACCESS_WELCOME_TEXT}
                </p>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-charcoal">link:</p>
                  <p className="break-all font-mono text-xs text-charcoal sm:text-sm">
                    {guestAccessUrl}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard.writeText(
                      guestAccessClipText(guestAccessUrl)
                    );
                    toast.message("Mensagem e link copiados.");
                  }}
                >
                  Copiar mensagem e link
                </Button>
              </div>
            ) : null}
              </CardContent>
            </Card>
          ) : null}

          {activeFormModal === "reservation" ? (
            <form
              onSubmit={(e) => void onCreate(e)}
              className="grid gap-3 sm:grid-cols-2 sm:gap-4"
            >
              <div className="space-y-2 sm:col-span-1">
                <Label htmlFor="na">Apto</Label>
                <select
                  id="na"
                  required
                  className="border-input flex h-9 w-full rounded-md border border-border bg-white px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  value={newApt}
                  onChange={(e) => setNewApt(e.target.value)}
                >
                  <option value="">Selecione…</option>
                  {ALLOWED_APARTMENT_NUMBERS.map((n) => {
                    const booked = formBookedApts.has(n);
                    // Apartamento que já tem reserva neste dia não aparece na lista
                    // (só se for o que está selecionado, para o aviso continuar coerente).
                    if (booked && n !== newApt) return null;
                    return (
                      <option
                        key={n}
                        value={n}
                        disabled={booked}
                        className={booked ? "text-muted-foreground" : undefined}
                      >
                        {n}
                        {booked ? " — já tem reserva neste dia" : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="space-y-2 sm:col-span-1">
                <Label htmlFor="ngn">Hóspede</Label>
                <Input
                  id="ngn"
                  type="text"
                  autoComplete="name"
                  placeholder="Nome do hóspede"
                  maxLength={200}
                  className="border-border bg-white"
                  value={newGuestName}
                  onChange={(e) => setNewGuestName(toUpperText(e.target.value))}
                />
              </div>
              <div className="space-y-2 sm:col-span-1">
                <Label htmlFor="nd">Data</Label>
                <Input
                  id="nd"
                  type="date"
                  min={todayStr}
                  className="border-border bg-white"
                  value={newReservationDate}
                  readOnly
                />
              </div>
              <div className="space-y-2 sm:col-span-1">
                <Label htmlFor="ns">Horário</Label>
                <select
                  id="ns"
                  className="border-input flex h-9 w-full rounded-md border border-border bg-white px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  value={newSlot}
                  onChange={(e) => {
                    slotPickedByUserRef.current = true;
                    setNewSlot(e.target.value);
                  }}
                >
                  {slotList.map((s) => {
                    const reason = reasonForSlot(s);
                    // Só os horários disponíveis aparecem (passados e ocupados ficam de fora).
                    // Exceção: o horário já escolhido, enquanto selecionado, para o aviso continuar coerente.
                    if (reason !== null && s !== newSlot) return null;
                    return (
                      <option
                        key={s}
                        value={s}
                        disabled={reason !== null}
                        className={reason ? "text-muted-foreground" : undefined}
                      >
                        {slotLabel(s)}
                        {reason ? ` — ${SLOT_BLOCK_LABEL[reason].toLowerCase()}` : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="space-y-2 sm:col-span-1">
                <Label htmlFor="nw">WhatsApp</Label>
                <Input
                  id="nw"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="(54) 99999-9999 ou +44 7911 123456"
                  className="border-border bg-white"
                  value={newWhatsapp}
                  onChange={(e) => setNewWhatsapp(e.target.value)}
                />
              </div>
              {(aptAlreadyBooked || slotReason || noFreeSlot) && (
                <p
                  className="text-destructive text-sm sm:col-span-2"
                  role="alert"
                >
                  {aptAlreadyBooked
                    ? "Este apartamento já possui reserva neste dia nesta instalação."
                    : slotReason
                      ? noFreeSlot
                        ? "Não há horários disponíveis neste dia."
                        : SLOT_BLOCK_MESSAGE[slotReason]
                      : "Não há horários disponíveis neste dia."}
                </p>
              )}
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="nn">Observações</Label>
                <Textarea
                  id="nn"
                  maxLength={2000}
                  value={newNotes}
                  onChange={(e) => setNewNotes(toUpperText(e.target.value))}
                  placeholder="Pedido especial, notas internas…"
                />
              </div>
              <div className="sm:col-span-2">
                <Button
                  type="submit"
                  disabled={
                    creating ||
                    formSummaryLoading ||
                    aptAlreadyBooked ||
                    slotReason !== null
                  }
                >
                  {creating ? "Salvando…" : "Registrar reserva"}
                </Button>
              </div>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
      </div>

      <AlertDialog
        open={!!pendingDelete}
        onOpenChange={(o) => !o && !deleting && setPendingDelete(null)}
      >
        <AlertDialogContent className="sm:max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar esta reserva?</AlertDialogTitle>
            <AlertDialogDescription>
              O horário voltará a ficar disponível para outros hóspedes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                void confirmDelete();
              }}
            >
              {deleting ? "Cancelando…" : "Sim, cancelar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
