"""H5.B: duas conexões psql sem rede; observa espera advisory antes de liberar commit."""
import datetime,json,subprocess,time
NAME='h5b-pg-synthetic'
info=json.loads(subprocess.check_output(['docker','inspect',NAME],text=True))[0]
assert info['HostConfig']['NetworkMode']=='none' and not info['HostConfig']['PortBindings'] and not info['Mounts']
base=['docker','exec','-i',NAME,'psql','-X','-q','-A','-t','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1']
def once(sql):
 p=subprocess.run(base,input=sql,text=True,capture_output=True,timeout=20)
 if p.returncode: raise AssertionError(p.stderr)
 return p.stdout.strip()
def client(label):
 return subprocess.Popen(['docker','exec','-i','-e',f'PGAPPNAME={label}',NAME,'psql','-X','-q','-A','-t','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
for i in range(30):
 day=(datetime.date(2099,5,1)+datetime.timedelta(days=i)).isoformat()
 once(f"INSERT INTO public.experience_sessions(experience,day,title,start_time,capacity) VALUES ('cinema','{day}','SINTETICO','20:00',1);")
 a=client('h5b_lock_a'); b=client('h5b_lock_b')
 try:
  a.stdin.write(f"BEGIN; INSERT INTO public.experience_bookings(experience,day,line,customer,apartment,name) VALUES ('cinema','{day}',1,'guest','101','SINTETICO');\n\\echo A_READY\n"); a.stdin.flush()
  assert a.stdout.readline().strip()=='A_READY'
  b.stdin.write(f"BEGIN; INSERT INTO public.experience_bookings(experience,day,line,customer,apartment,name) VALUES ('cinema','{day}',2,'guest','102','SINTETICO'); COMMIT;\n");b.stdin.flush()
  deadline=time.monotonic()+10; waiting=False
  while time.monotonic()<deadline:
   if once("SELECT count(*) FROM pg_stat_activity WHERE application_name='h5b_lock_b' AND wait_event_type='Lock' AND wait_event='advisory';")=='1': waiting=True;break
   if b.poll() is not None:break
   time.sleep(.05)
  assert waiting,'segunda conexão não demonstrou espera na barreira advisory'
  a.stdin.write('COMMIT;\n\\q\n');a.stdin.flush();a.wait(timeout=10)
  b.stdin.close();b.wait(timeout=10);err=b.stderr.read()
  assert b.returncode!=0 and 'Capacidade de cinema atingida' in err,(b.returncode,err)
  assert once(f"SELECT count(*) FROM public.experience_bookings WHERE experience='cinema' AND day='{day}' AND cancelled_at IS NULL;")=='1'
 finally:
  for p in (a,b):
   if p.poll() is None:p.kill();p.wait()
print('H5B-C1: 30/30 disputas da última vaga com espera advisory comprovada; zero excesso')
# Controle: dia diferente progride antes de liberar a sessão A.
one='2099-06-01';two='2099-06-02'
once(f"INSERT INTO public.experience_sessions(experience,day,title,start_time,capacity) VALUES ('cinema','{one}','A','20:00',1),('cinema','{two}','B','20:00',1);")
a=client('h5b_independent_a')
try:
 a.stdin.write(f"BEGIN; INSERT INTO public.experience_bookings(experience,day,line,customer,apartment,name) VALUES ('cinema','{one}',1,'guest','101','A');\n\\echo A_READY\n");a.stdin.flush();assert a.stdout.readline().strip()=='A_READY'
 once(f"SET statement_timeout='2s'; INSERT INTO public.experience_bookings(experience,day,line,customer,apartment,name) VALUES ('cinema','{two}',1,'guest','102','B');")
 assert a.poll() is None
 a.stdin.write('COMMIT;\n\\q\n');a.stdin.flush();a.wait(timeout=10)
 print('H5B-C2: outro dia progrediu enquanto primeira transação permaneceu aberta (1 ensaio)')
finally:
 if a.poll() is None:a.kill();a.wait()
