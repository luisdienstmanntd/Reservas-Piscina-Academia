import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
const m=vi.hoisted(()=>({auth:vi.fn(),admin:vi.fn(),fetch:vi.fn()}));
vi.mock('@/lib/reception-auth',()=>({readReceptionAuthed:m.auth}));
vi.mock('@/lib/supabase/admin',()=>({getAdminClient:m.admin}));
import {loadExperience} from './experiences';
const day='2099-01-01';
const res=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
beforeEach(()=>{vi.resetAllMocks();m.auth.mockResolvedValue(true);m.admin.mockReturnValue(createClient('http://127.0.0.1:3348','synthetic',{auth:{persistSession:false},global:{fetch:m.fetch}}));});
describe.each(['wine','pizza'] as const)('H5.B.1 capacidade %s',kind=>{
 const key={experience:kind,day};
 it('identifica configuração consultada',async()=>{m.fetch.mockImplementation(async(u:string)=>res(u.includes('_daily_capacity')?[{capacity:18}]:[]));expect(await loadExperience(key)).toMatchObject({ok:true,capacity:18,capacityStatus:'configured'});});
 it('usa padrão apenas quando não existe configuração',async()=>{m.fetch.mockImplementation(async()=>res([]));expect(await loadExperience(key)).toMatchObject({ok:true,capacity:12,capacityStatus:'default'});});
 it.each([[403,'42501','authorization'],[500,'XX000','unexpected'],[503,'PGRST000','connection']] as const)('informa indisponibilidade %s sem apresentar padrão',async(status,code,reason)=>{m.fetch.mockImplementation(async(u:string)=>u.includes('_daily_capacity')?res({code,message:'sintético'},status):res([]));expect(await loadExperience(key)).toMatchObject({ok:true,capacity:null,capacityStatus:'unavailable',capacityError:reason});});
 it('identifica valor inválido sem usar padrão',async()=>{m.fetch.mockImplementation(async(u:string)=>res(u.includes('_daily_capacity')?[{capacity:-1}]:[]));expect(await loadExperience(key)).toMatchObject({ok:true,capacity:null,capacityStatus:'unavailable',capacityError:'invalid'});});
 it('recupera após nova tentativa',async()=>{let failed=true;m.fetch.mockImplementation(async(u:string)=>u.includes('_daily_capacity')?(failed?res({code:'XX000'},500):res([{capacity:9}])):res([]));expect(await loadExperience(key)).toMatchObject({capacity:null});failed=false;expect(await loadExperience(key)).toMatchObject({capacity:9,capacityStatus:'configured'});});
});
