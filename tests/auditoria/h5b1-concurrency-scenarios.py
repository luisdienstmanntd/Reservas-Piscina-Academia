"""H5.B: corridas com barreira observada; somente contêiner descartável sem rede."""
import datetime,json,subprocess,time
NAME='h5b-pg-synthetic'; info=json.loads(subprocess.check_output(['docker','inspect',NAME],text=True))[0]
assert info['HostConfig']['NetworkMode']=='none' and not info['HostConfig']['PortBindings'] and not info['Mounts']
base=['docker','exec','-i',NAME,'psql','-X','-q','-A','-t','-U','postgres','-d','h5b1_final','-v','ON_ERROR_STOP=1']
def once(sql):
 p=subprocess.run(base,input=sql,text=True,capture_output=True,timeout=20)
 if p.returncode: raise AssertionError(p.stderr)
 return p.stdout.strip()
def client(label):return subprocess.Popen(['docker','exec','-i','-e',f'PGAPPNAME={label}',NAME,'psql','-X','-q','-A','-t','-U','postgres','-d','h5b1_final','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
def race(a_sql,b_sql,expected_failure):
 a=client('h5b_race_a');b=client('h5b_race_b')
 try:
  a.stdin.write('BEGIN; '+a_sql+'\n\\echo A_READY\n');a.stdin.flush()
  while True:
   line=a.stdout.readline()
   if not line:raise AssertionError('conexão A terminou antes da barreira')
   if line.strip()=='A_READY':break
  b.stdin.write('BEGIN; '+b_sql+' COMMIT;\n');b.stdin.flush()
  deadline=time.monotonic()+10;waiting=False
  while time.monotonic()<deadline:
   if once("SELECT count(*) FROM pg_stat_activity WHERE application_name='h5b_race_b' AND wait_event_type='Lock' AND wait_event='advisory';")=='1':waiting=True;break
   if b.poll() is not None:break
   time.sleep(.05)
  assert waiting,'espera na trava não comprovada'
  a.stdin.write('COMMIT;\n\\q\n');a.stdin.flush();a.wait(timeout=10);assert a.returncode==0
  b.stdin.close();b.wait(timeout=10);err=b.stderr.read()
  if expected_failure:assert b.returncode!=0 and expected_failure in err,(b.returncode,err)
  else:assert b.returncode==0,(b.returncode,err)
 finally:
  for p in (a,b):
   if p.poll() is None:p.kill();p.wait()
for scenario in ['reduzir','cancelar_inscricao','cancelar_sessao','editar']:
 for i in range(30):
  offset={'reduzir':0,'cancelar_inscricao':40,'cancelar_sessao':80,'editar':120}[scenario]+i
  day=(datetime.date(2105,1,1)+datetime.timedelta(days=offset)).isoformat(); cap=2 if scenario in ('reduzir','editar') else 1
  once(f"INSERT INTO public.experience_sessions(experience,day,title,start_time,capacity) VALUES ('cinema','{day}','SINTETICO','20:00',{cap}); INSERT INTO public.experience_bookings(experience,day,line,customer,apartment,name,pax) VALUES ('cinema','{day}',1,'guest','101','SINTETICO',1);")
  add=f"INSERT INTO public.experience_bookings(experience,day,line,customer,apartment,name,pax) VALUES ('cinema','{day}',2,'guest','102','SINTETICO',1);"
  if scenario=='reduzir': a=f"UPDATE public.experience_sessions SET capacity=1 WHERE experience='cinema' AND day='{day}';";failure='Capacidade de cinema atingida';expect='1|1'
  elif scenario=='cancelar_inscricao': a=f"UPDATE public.experience_bookings SET cancelled_at=now() WHERE experience='cinema' AND day='{day}' AND line=1;";failure=None;expect='1|1'
  elif scenario=='cancelar_sessao':a=f"SELECT public.delete_experience('cinema','{day}');";failure='cancelado';expect='0|1'
  else:a=f"UPDATE public.experience_bookings SET pax=2 WHERE experience='cinema' AND day='{day}' AND line=1;";failure='Capacidade de cinema atingida';expect='1|1'
  race(a,add,failure)
  found=once(f"SELECT count(*) FILTER (WHERE cancelled_at IS NULL)||'|'||count(*) FILTER (WHERE line=1) FROM public.experience_bookings WHERE experience='cinema' AND day='{day}';")
  assert found==expect,(scenario,day,found)
 print(f'{scenario}: 30/30 com espera advisory observada, estado final verificado',flush=True)
