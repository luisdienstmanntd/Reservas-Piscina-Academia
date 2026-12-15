"""H5.A — duas sessões PostgreSQL sintéticas em contêiner explicitamente isolado."""
import json, subprocess, concurrent.futures
NAME='h5a-audit-20261214'
def run(sql):
    return subprocess.run(['docker','exec','-i',NAME,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','--single-transaction'],input=sql,text=True,capture_output=True,timeout=20)
info=json.loads(subprocess.check_output(['docker','inspect',NAME],text=True))[0]
assert info['HostConfig']['NetworkMode']=='none' and not info['HostConfig']['PortBindings'] and not info['Mounts']
setup="INSERT INTO public.experience_sessions VALUES ('wine','2099-12-04','VINICOLA SINTETICA','20:00'); INSERT INTO public.wine_daily_capacity VALUES ('2099-12-04',1);"
assert run(setup).returncode==0
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    futures=[pool.submit(run,"INSERT INTO public.experience_bookings(experience,day,line,customer,name,pax) VALUES ('wine','2099-12-04',%d,'external','SINTETICO',1);" % line) for line in (1,2)]
    result=[f.result().returncode for f in futures]
assert result==[0,0],result
verify=run("DO $$ BEGIN IF (SELECT sum(pax) FROM public.experience_bookings WHERE experience='wine' AND day='2099-12-04') <> 2 THEN RAISE EXCEPTION 'resultado inesperado'; END IF; END $$;")
assert verify.returncode==0
print('H5A-V02: duas sessões concorrentes, linhas distintas, 2/2 aceitas para capacidade 1')
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    futures=[pool.submit(run,"INSERT INTO public.experience_bookings(experience,day,line,customer,name,pax) VALUES ('wine','2099-12-04',3,'external','SINTETICO',1);") for _ in range(2)]
    result=[f.result().returncode for f in futures]
assert sorted(result)==[0,3],result
print('H5A-C01: duas sessões concorrentes, mesma linha, uma aceita e outra recusada pela chave primária')
