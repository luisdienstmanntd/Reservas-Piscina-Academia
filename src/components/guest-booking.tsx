"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { clearLegacyGuestContacts } from "@/lib/guest-contact-storage";
import { saveStayGuestContact } from "@/app/actions/stays";
import { CalendarDays, ChevronLeft, Home } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  changeGuestReservation,
  createGuestReservation,
  getReservationDaySummary,
  readGuestReservationForReconciliation,
} from "@/app/actions/reservations";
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
import { hourRangeLabel } from "@/lib/my-reservations";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { guestWhatsappRequiredSchema } from "@/lib/booking-zod";
import { toUpperText } from "@/lib/text-case";
import { cn } from "@/lib/utils";
import { hotelCalendarDate } from "@/lib/hotel-time";
import {
  normalizeSlotStart,
  slotLabel,
  slotStartsFor,
  type Facility,
} from "@/lib/reservations";
import {
  SLOT_BLOCK_LABEL,
  SLOT_BLOCK_MESSAGE,
  slotBlockReason,
} from "@/lib/slot-availability";

type Step = 1 | 2 | 3;

function fromYmd(localYmd: string): Date {
  const [y, m, d] = localYmd.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

const STEP3_HINT = "Toque em um horário para reservar";

const copy: Record<Facility, { title: string }> = {
  pool: { title: "Agendamento da Piscina" },
  gym: { title: "Agendamento da Academia" },
};

export function GuestBooking({
  facility,
  apartmentNumber,
  guestCheckoutDate,
  savedContact = null,
}: {
  facility: Facility;
  apartmentNumber: string;
  guestCheckoutDate: string;
  /** Nome e WhatsApp já gravados na estadia deste link (valem até o check-out, em qualquer aparelho). */
  savedContact?: { name: string; whatsapp: string } | null;
}) {
  const slots = useMemo(() => slotStartsFor(facility), [facility]);
  const t = copy[facility];
  const apartment = apartmentNumber.trim();

  // Quem já informou nome e WhatsApp nesta estadia vai direto ao calendário (os dados vêm do servidor).
  const [step, setStep] = useState<Step>(savedContact ? 2 : 1);
  const [guestName, setGuestName] = useState(
    savedContact ? toUpperText(savedContact.name) : ""
  );
  const [whatsapp, setWhatsapp] = useState(savedContact?.whatsapp ?? "");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [occupied, setOccupied] = useState<Set<string>>(new Set());
  const [apartmentBookedThisDay, setApartmentBookedThisDay] = useState(false);
  /** Horário da reserva do próprio hóspede neste dia (pode ser trocada por outro horário livre). */
  const [ownSlot, setOwnSlot] = useState<string | null>(null);
  /** Troca aguardando o "sim" do hóspede: horário novo e horário atual (para o texto). Não depende de `ownSlot`. */
  const [pendingChange, setPendingChange] = useState<{
    slot: string;
    from: string | null;
  } | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  /** Diferença entre o relógio do servidor e o deste aparelho (o "já passou" usa o relógio do hotel). */
  const [serverSkewMs, setServerSkewMs] = useState(0);
  const [, setMinuteTick] = useState(0);
  const slotsReqRef = useRef(0);
  const [submitting, setSubmitting] = useState(false);
  /** Trava imediata contra duplo toque (o estado `submitting` só muda na próxima renderização). */
  const submittingRef = useRef(false);
  const pendingReservationIdRef = useRef("");
  const bookingMountedRef = useRef(true);
  /** Depois de reservar/trocar o hóspede vai para a página inicial; mantém os botões travados até lá. */
  const redirectingRef = useRef(false);

  const router = useRouter();

  useEffect(() => {
    bookingMountedRef.current = true;
    return () => { bookingMountedRef.current = false; };
  }, []);

  const todayStr = useMemo(() => hotelCalendarDate(), []);

  const minDate = useMemo(() => fromYmd(todayStr), [todayStr]);
  const maxDate = useMemo(
    () => fromYmd(guestCheckoutDate),
    [guestCheckoutDate]
  );

  const headerDisplayDate = useMemo(() => {
    if (selectedDate) return selectedDate;
    return fromYmd(todayStr);
  }, [selectedDate, todayStr]);

  const loadOccupied = useCallback(
    async (ymd: string, options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;
      const req = ++slotsReqRef.current;
      if (!silent) setLoadingSlots(true);
      try {
        const r = await getReservationDaySummary(ymd, facility, {
          asGuest: true,
        });
        if (req !== slotsReqRef.current) return; // resposta de uma consulta antiga
        if (!r.ok) {
          if (!silent) toast.error(r.error);
          return;
        }
        setServerSkewMs(r.serverNowMs - Date.now());
        setOccupied(
          new Set(r.occupiedSlots.map((s) => normalizeSlotStart(s)))
        );
        setApartmentBookedThisDay(r.ownApartmentBooked);
        setOwnSlot(r.ownSlot ? normalizeSlotStart(r.ownSlot) : null);
        pendingReservationIdRef.current = r.ownReservationId ?? "";
      } catch {
        // Atualização em segundo plano que falhou: mantém o que já está na tela.
        if (!silent) {
          toast.error(
            "Falha de rede ao carregar horários. Verifique a internet e tente de novo."
          );
        }
      } finally {
        if (bookingMountedRef.current && req === slotsReqRef.current) setLoadingSlots(false);
      }
    },
    [facility]
  );

  // Versões antigas guardavam os dados no navegador: apaga o que sobrou (agora ficam só na estadia, no servidor).
  useEffect(() => {
    try {
      clearLegacyGuestContacts(window.localStorage);
    } catch {
      /* sem armazenamento: nada a limpar */
    }
  }, []);

  useEffect(() => {
    if (step !== 3 || !selectedDate) return;
    const ymd = format(selectedDate, "yyyy-MM-dd");
    void loadOccupied(ymd);
    // Outro hóspede pode reservar enquanto esta tela está aberta: atualiza em segundo plano.
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") {
        void loadOccupied(ymd, { silent: true });
      }
    };
    const refreshId = window.setInterval(refreshIfVisible, 20_000);
    const clockId = window.setInterval(() => setMinuteTick((n) => n + 1), 30_000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    window.addEventListener("focus", refreshIfVisible);
    return () => {
      window.clearInterval(refreshId);
      window.clearInterval(clockId);
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.removeEventListener("focus", refreshIfVisible);
    };
  }, [step, selectedDate, loadOccupied]);

  function submitIdentify(e: React.FormEvent) {
    e.preventDefault();
    if (!apartment) {
      toast.error("Dados da estadia em falta. Use o link da recepção.");
      return;
    }
    if (guestCheckoutDate < todayStr) {
      toast.error("Estadia expirada. Peça um novo link na recepção.");
      return;
    }
    const phone = guestWhatsappRequiredSchema.safeParse(whatsapp);
    if (!phone.success) {
      toast.error(phone.error.issues[0]?.message);
      return;
    }
    setWhatsapp(phone.data);
    // Grava na estadia (vale até o check-out, em qualquer aparelho). Se falhar, segue: a reserva grava de novo.
    void saveStayGuestContact({
      guestName: guestName.trim() || undefined,
      guestWhatsapp: phone.data,
    }).catch(() => undefined);
    setStep(2);
    setSelectedDate(undefined);
  }

  /** Reserva feita/trocada: leva o hóspede à página inicial, onde aparecem as reservas dele. */
  function goHomeAfterBooking(message: string) {
    redirectingRef.current = true;
    toast.success(message);
    router.push("/");
    router.refresh();
  }

  function goBackFromStep() {
    if (step === 2) {
      setStep(1);
      return;
    }
    if (step === 3) setStep(2);
  }

  /** Tocar numa data abre direto a tela de horários (sem botão "Ver horários"). */
  function pickDate(date: Date | undefined) {
    if (!date) return;
    const ymd = format(date, "yyyy-MM-dd");
    if (ymd < todayStr || ymd > guestCheckoutDate) {
      toast.error("Data fora do período da sua estadia.");
      return;
    }
    setSelectedDate(date);
    setStep(3);
  }

  /** Motivo pelo qual o horário está indisponível agora (ou `null` se pode reservar). */
  function reasonFor(slot: string, ymd: string) {
    const nowMs = Date.now() + serverSkewMs;
    return slotBlockReason({
      facility,
      reservationDateYmd: ymd,
      slotStart: slot,
      occupied,
      // Com reserva própria no dia os outros horários livres servem para TROCAR (limite segue 1 por dia).
      apartmentBooked: apartmentBookedThisDay && !ownSlot,
      todayYmd: hotelCalendarDate(new Date(nowMs)),
      nowMs,
    });
  }

  /** Horários que já passaram não aparecem para o hóspede; os demais bloqueados ficam só em cinza. */
  const visibleSlots = selectedDate
    ? slots
        .map((slot) => ({
          slot,
          reason: reasonFor(slot, format(selectedDate, "yyyy-MM-dd")),
        }))
        .filter((x) => x.reason !== "past")
    : [];

  async function pickSlot(slot: string) {
    if (!selectedDate || submitting || submittingRef.current) return;
    const reason = reasonFor(slot, format(selectedDate, "yyyy-MM-dd"));
    if (reason) {
      toast.error(SLOT_BLOCK_MESSAGE[reason]);
      return;
    }
    // Já tem reserva neste dia: em vez de criar outra, pergunta se quer trocar o horário.
    if (ownSlot) {
      setPendingChange({ slot, from: ownSlot });
      return;
    }
    const ymd = format(selectedDate, "yyyy-MM-dd");
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const r = await createGuestReservation({
        facility,
        reservationDate: ymd,
        slotStart: slot,
        guestWhatsapp: whatsapp,
        guestName: guestName.trim() ? guestName : undefined,
      });
      if (!r.ok) {
        // O servidor diz que o apartamento já tem reserva neste dia: oferece TROCAR em vez de só recusar.
        if (r.existingSlot && normalizeSlotStart(r.existingSlot) !== normalizeSlotStart(slot)) {
          setOwnSlot(normalizeSlotStart(r.existingSlot));
          setApartmentBookedThisDay(true);
          setPendingChange({ slot, from: normalizeSlotStart(r.existingSlot) });
          void loadOccupied(ymd, { silent: true });
          return;
        }
        toast.error(r.error);
        if (
          r.code === "conflict" ||
          r.code === "network" ||
          r.code === "validation"
        ) {
          await loadOccupied(ymd, { silent: true });
        }
        return;
      }
      goHomeAfterBooking("Reserva confirmada!");
    } catch {
      toast.error(
        "Conexão interrompida. Sua seleção foi mantida — tente confirmar de novo."
      );
    } finally {
      if (!redirectingRef.current) {
        submittingRef.current = false;
        setSubmitting(false);
      }
    }
  }

  async function confirmChange() {
    const requestedSlot = pendingChange?.slot;
    setPendingChange(null);
    // Só o horário novo importa aqui: o servidor localiza e confere a reserva atual.
    if (!requestedSlot || !selectedDate || submittingRef.current) return;
    const ymd = format(selectedDate, "yyyy-MM-dd");
    const originalSlot = ownSlot;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const r = await changeGuestReservation({
        facility,
        reservationDate: ymd,
        slotStart: requestedSlot,
      });
      if (!r.ok) {
        toast.error(r.error);
        await loadOccupied(ymd, { silent: true });
        return;
      }
      goHomeAfterBooking("Reserva alterada!");
    } catch {
      try {
        const first = await readGuestReservationForReconciliation({
          facility,
          reservationDate: ymd,
          reservationId: pendingReservationIdRef.current,
          checkoutDate: guestCheckoutDate,
        });
        if (first.ok && first.slotStart === normalizeSlotStart(requestedSlot)) {
          goHomeAfterBooking("Reserva alterada!");
          return;
        }
        if (!first.ok || first.slotStart !== originalSlot) {
          toast.error("Não foi possível confirmar a alteração. Confira sua reserva em Suas reservas antes de tentar novamente.");
          return;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 250));
        const second = await readGuestReservationForReconciliation({
          facility,
          reservationDate: ymd,
          reservationId: pendingReservationIdRef.current,
          checkoutDate: guestCheckoutDate,
        });
        if (second.ok && second.slotStart === normalizeSlotStart(requestedSlot)) {
          goHomeAfterBooking("Reserva alterada!");
        } else {
          toast.error("Não foi possível confirmar a alteração. Confira sua reserva em Suas reservas antes de tentar novamente.");
        }
      } catch {
        toast.error("Não foi possível confirmar a alteração. Confira sua reserva em Suas reservas antes de tentar novamente.");
      }
    } finally {
      if (!redirectingRef.current) {
        submittingRef.current = false;
        setSubmitting(false);
      }
    }
  }

  const gridCols =
    facility === "gym"
      ? "grid-cols-4 sm:grid-cols-6"
      : "grid-cols-4";

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <div className="border-border/50 flex shrink-0 items-center justify-between gap-2 border-b bg-background px-3 py-1.5 text-[11px] text-charcoal sm:text-xs">
        <Link
          href="/"
          className="text-muted-foreground inline-flex items-center gap-1 hover:text-charcoal"
        >
          <Home className="size-3.5 shrink-0 opacity-70" aria-hidden />
          Início
        </Link>
        <span className="flex items-center gap-1.5 capitalize tabular-nums">
          <CalendarDays className="text-muted-foreground size-3.5 shrink-0" aria-hidden />
          {format(headerDisplayDate, "EEE, dd MMM yyyy", { locale: ptBR })}
        </span>
      </div>

      <main className="flex min-h-0 min-w-0 flex-1 flex-col px-3 pt-2 pb-1">
        <div className="mx-auto flex min-h-0 w-full max-w-lg flex-1 flex-col overflow-y-auto overscroll-contain md:max-w-2xl">
          <div className="space-y-2 pb-2">
            <Image
              src="/logo-valle-dincanto.jpg"
              alt="Logo Valle D'Incanto"
              width={1024}
              height={364}
              className="mx-auto mb-1 h-10 w-auto max-w-[min(100%,10rem)] object-contain object-center sm:h-11 md:h-12"
            />
            <h1 className="font-serif text-charcoal text-center text-base font-semibold tracking-tight sm:text-lg">
              {t.title}
            </h1>

            {step > 1 && step < 4 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-charcoal/80 h-8 px-2 text-xs"
                onClick={goBackFromStep}
              >
                <ChevronLeft className="size-4" />
                Voltar
              </Button>
            )}

            {step === 1 && (
              <Card className="border-border/80 shadow-sm">
                <CardHeader className="space-y-0.5 p-3 pb-2">
                  <CardTitle className="font-serif text-charcoal text-base font-semibold">
                    APTO {apartment || "—"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 p-3 pt-0">
                  <form
                    onSubmit={submitIdentify}
                    className="flex flex-col gap-3"
                  >
                    <div className="space-y-1">
                      <Label htmlFor="gn" className="text-charcoal text-xs">
                        Nome do hóspede
                      </Label>
                      <Input
                        id="gn"
                        type="text"
                        autoComplete="name"
                        maxLength={200}
                        placeholder="Como prefere ser chamado"
                        className="border-border h-9 bg-white text-sm"
                        value={guestName}
                        onChange={(e) => setGuestName(toUpperText(e.target.value))}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="wa" className="text-charcoal text-xs">
                        WhatsApp
                      </Label>
                      <Input
                        id="wa"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        required
                        placeholder="(54) 99999-9999 ou +44 7911 123456"
                        className="border-border h-9 bg-white text-sm"
                        value={whatsapp}
                        onChange={(e) => setWhatsapp(e.target.value)}
                      />
                    </div>
                    <Button type="submit" className="h-10 w-full" size="default">
                      Continuar
                    </Button>
                  </form>
                </CardContent>
              </Card>
            )}

            {step === 2 && (
              <Card className="border-border/80 shadow-sm">
                <CardContent className="p-3">
                  {/* Só o calendário, ocupando toda a largura. Tocar numa data abre direto os horários. */}
                  <div className="rounded-lg border border-border/60 bg-white p-1">
                    <Calendar
                      mode="single"
                      selected={selectedDate}
                      onSelect={pickDate}
                      disabled={{ before: minDate, after: maxDate }}
                      defaultMonth={minDate}
                      className="block w-full border-0 p-0 shadow-none [&_.rdp-months]:max-w-none! [&_.rdp-months]:w-full! [&_.rdp-month]:w-full! [&_table]:w-full! [&_.rdp-day]:w-auto! [&_.rdp-weekday]:w-auto!"
                    />
                  </div>
                </CardContent>
              </Card>
            )}

            {step === 3 && selectedDate && (
              <Card className="border-border/80 shadow-sm">
                <CardHeader className="space-y-1 p-3 pb-2">
                  <p className="text-muted-foreground text-xs leading-snug">
                    {STEP3_HINT}
                  </p>
                  {ownSlot ? (
                    <p className="text-charcoal text-[11px] font-medium leading-snug">
                      Você já tem reserva neste dia ({hourRangeLabel(ownSlot)}).
                      Para trocar o horário, toque em outro horário livre.
                    </p>
                  ) : apartmentBookedThisDay ? (
                    <p className="text-destructive text-[11px] font-medium leading-snug">
                      Limite diário atingido. Para reservar mais de 1 horário
                      nesta data, consulte a recepção.
                    </p>
                  ) : null}
                </CardHeader>
                <CardContent className="flex flex-col gap-2 p-3 pt-0">
                  {loadingSlots ? (
                    <p className="text-muted-foreground py-4 text-center text-xs">
                      Carregando…
                    </p>
                  ) : (
                    <>
                      <p
                        className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] leading-snug"
                        aria-hidden
                      >
                        <span className="inline-flex items-center gap-1">
                          <span className="inline-block size-3 rounded-sm border border-slot-available/50 bg-slot-available" />
                          Disponível
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="inline-block size-3 rounded-sm border border-slot-occupied bg-slot-occupied" />
                          Indisponível
                        </span>
                      </p>
                      {visibleSlots.length === 0 ? (
                        <p className="text-muted-foreground py-3 text-center text-xs">
                          Não há mais horários disponíveis hoje. Escolha outro
                          dia.
                        </p>
                      ) : null}
                      <ul className={cn("grid gap-1.5", gridCols)}>
                        {visibleSlots.map(({ slot, reason }) => {
                          const taken = reason !== null;
                          const label = slotLabel(slot);
                          return (
                            <li key={slot}>
                              <button
                                type="button"
                                disabled={taken || submitting}
                                onClick={() => void pickSlot(slot)}
                                aria-label={
                                  reason
                                    ? `${label}, indisponível: ${SLOT_BLOCK_LABEL[reason].toLowerCase()}`
                                    : `${label}, disponível`
                                }
                                className={cn(
                                  "flex min-h-[2.75rem] w-full flex-col items-center justify-center rounded-md border px-0.5 py-1 text-center text-[10px] leading-tight font-semibold transition-[transform,opacity] sm:min-h-[3rem] sm:text-[11px]",
                                  taken
                                    ? "border-slot-occupied bg-slot-occupied text-slot-occupied-fg cursor-not-allowed"
                                    : "border-slot-available/50 bg-slot-available text-slot-available-fg active:scale-[0.97]"
                                )}
                              >
                                <span className="tabular-nums">{label}</span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>

      <footer className="bg-footer flex w-full shrink-0 flex-col items-center gap-1 py-2 text-center text-footer-fg/95">
        <p className="text-[10px] font-medium uppercase tracking-[0.25em] text-footer-fg/90 sm:text-[11px]">
          Hotel Valle D&apos;incanto
        </p>
        <p className="text-[10px] leading-tight sm:text-[11px]">
          Dúvidas, fale conosco através do ramal 9
        </p>
      </footer>

      <AlertDialog
        open={pendingChange !== null}
        onOpenChange={(open) => {
          if (!open) setPendingChange(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Deseja alterar a reserva para{" "}
              {pendingChange ? hourRangeLabel(pendingChange.slot) : ""}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingChange?.from
                ? `Seu horário atual (${hourRangeLabel(pendingChange.from)}) será liberado para outros hóspedes.`
                : "Seu horário atual será liberado para outros hóspedes."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Manter o horário atual</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmChange()}>
              Alterar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
