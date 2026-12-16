import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
const m = vi.hoisted(() => ({ auth: vi.fn(), admin: vi.fn(), fetch: vi.fn() }));
vi.mock('@/lib/reception-auth', () => ({ readReceptionAuthed: m.auth }));
vi.mock('@/lib/supabase/admin', () => ({ getAdminClient: m.admin }));
import { nextExperienceDay, listExperienceDays, loadExperience, savePizzaCapacity, saveWineCapacity, editExperienceDetails, setupExperience, editCinemaSession, saveExperienceBooking, deleteExperienceBooking, moveExperience, deleteExperience } from './experiences';
const day = '2099-01-01'; const key = {experience:'wine',day};
const response = (x: unknown, status=200) => new Response(JSON.stringify(x), { status, headers: {'Content-Type':'application/json'} });
beforeEach(() => { vi.resetAllMocks(); m.auth.mockResolvedValue(false); m.admin.mockReturnValue(createClient('http://localhost:3348','synthetic',{auth:{persistSession:false},global:{fetch:m.fetch}})); });
describe('H5.A — ações da recepção com serviços simulados', () => {
 it.each([
  ['próxima sessão', () => nextExperienceDay(key)], ['datas', () => listExperienceDays(key)], ['carregar', () => loadExperience(key)],
  ['capacidade pizza', () => savePizzaCapacity(day, 1)], ['capacidade vinho', () => saveWineCapacity(day, 1)],
  ['editar detalhes', () => editExperienceDetails('wine',day,{title:'SINTETICO',start_time:'20:00'})],
  ['configurar', () => setupExperience(key,{title:'SINTETICO',start_time:'20:00'})],
  ['editar cinema', () => editCinemaSession({experience:'cinema',day},{title:'SINTETICO',start_time:'20:00'},{title:'ANTERIOR',start_time:'19:00'})],
  ['inscrever', () => saveExperienceBooking({...key,line:1},{customer:'external',name:'SINTETICO',pax:3,revision:null})],
  ['excluir inscrição', () => deleteExperienceBooking({...key,line:1},'00000000-0000-4000-8000-000000000001')],
  ['mover', () => moveExperience(key,'2099-01-02')], ['excluir experiência', () => deleteExperience(key)],
 ] as const)('nega %s sem sessão antes de obter cliente privilegiado', async (_nome, action) => {
  expect(await action()).toMatchObject({ok:false}); expect(m.admin).not.toHaveBeenCalled(); expect(m.fetch).not.toHaveBeenCalled();
 });
 it('falha genérica na capacidade do vinho é apresentada como indisponível', async () => {
  m.auth.mockResolvedValue(true); m.fetch.mockImplementation(async (url: string) => url.includes('wine_daily_capacity') ? response({message:'erro sintético'},500) : response([]));
  expect(await loadExperience(key)).toMatchObject({ok:true,capacity:null,capacityStatus:'unavailable'});
 });
 it('inscrição direta de vinho não consulta capacidade antes do insert', async () => {
  m.auth.mockResolvedValue(true); m.fetch.mockImplementation(async (url: string, opts: RequestInit) => opts.method === 'GET' ? response([{day}]) : response([{line:1}]));
  expect(await saveExperienceBooking({...key,line:1},{customer:'external',name:'SINTETICO',pax:3,revision:null})).toMatchObject({ok:true});
  expect(m.fetch.mock.calls.every(([url]) => !String(url).includes('wine_daily_capacity'))).toBe(true);
 });
});
