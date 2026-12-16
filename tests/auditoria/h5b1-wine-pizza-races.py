import subprocess,time,json
N='h5b-pg-synthetic'; i=json.loads(subprocess.check_output(['docker','inspect',N],text=True))[0]; assert i['HostConfig']['NetworkMode']=='none' and not i['Mounts'] and not i['HostConfig']['PortBindings']
base=['docker','exec','-i',N,'psql','-X','-q','-A','-t','-U','postgres','-d','h5b1_race20261215','-v','ON_ERROR_STOP=1']
def run(s):
 p=subprocess.run(base,input=s,text=True,capture_output=True,timeout=15)
 if p.returncode:raise RuntimeError(p.stderr)
 return p.stdout.strip()
def client(name):return subprocess.Popen(['docker','exec','-i','-e',f'PGAPPNAME={name}',N,'psql','-X','-q','-A','-t','-U','postgres','-d','h5b1_race20261215','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
def race(a_sql,b_sql,fail=False):
 a=client('h5b1_wpa');b=client('h5b1_wpb')
 try:
  a.stdin.write('begin; '+a_sql+'\n\\echo READY\n');a.stdin.flush()
  while True:
   l=a.stdout.readline()
   if not l:raise RuntimeError('first transaction failed')
   if l.strip()=='READY':break
  b.stdin.write('begin; '+b_sql+' commit;\n');b.stdin.flush();deadline=time.monotonic()+10;waiting=False
  while time.monotonic()<deadline:
   if run("select count(*) from pg_stat_activity where application_name='h5b1_wpb' and wait_event_type='Lock'")=='1': waiting=True;break
   if b.poll() is not None:break
   time.sleep(.1)
  assert waiting,'overlap not observed';a.stdin.write('commit;\n\\q\n');a.stdin.flush();a.wait(timeout=10);b.stdin.close();b.wait(timeout=10)
  assert a.returncode==0 and ((b.returncode!=0)==fail),(a.returncode,b.returncode,b.stderr.read())
 finally:
  for p in (a,b):
   if p.poll() is None:p.kill();p.wait()
for k in ['wine','pizza']:
 def setup(day):
  if k=='wine':run(f"insert into public.experience_sessions(experience,day,title,start_time) values('wine','{day}','Synthetic','19:00')")
 def ins(day,line,pax):
  fields,vals=('pax',str(pax)) if k=='wine' else ('adults,children',f'{pax},0')
  return f"insert into public.experience_bookings(experience,day,line,customer,apartment,name,{fields}) values('{k}','{day}',{line},'guest','101','Synthetic',{vals});"
 day='2111-01-01';setup(day);race(ins(day,1,2),ins(day,2,3));field='pax' if k=='wine' else 'adults+children';assert run(f"select sum({field}) from public.experience_bookings where experience='{k}' and day='{day}' and cancelled_at is null")=='5'
 day='2111-01-02';setup(day);run(ins(day,1,2));race(f"select public.delete_experience('{k}','{day}');",ins(day,2,1),True);assert run(f"select count(*) from public.experience_bookings where experience='{k}' and day='{day}' and cancelled_at is null")=='0'
 day='2111-01-03';setup(day);run(ins(day,1,2));run(f"select public.delete_experience('{k}','{day}')");race(f"select public.h5b_reopen_experience('{k}','{day}');",f"select public.delete_experience('{k}','{day}');");assert run(f"select count(*) from public.experience_bookings where experience='{k}' and day='{day}' and cancelled_at is null")=='0'
 day='2111-01-04';target='2111-01-05';setup(day);run(ins(day,1,2));race(f"select public.move_experience('{k}','{day}','{target}');",ins(day,2,1),True);assert run(f"select count(*) from public.experience_bookings where experience='{k}' and day='{target}' and cancelled_at is null")=='1'
 print(k,': 4 cenários concorrentes com espera observada e estado final verificado',flush=True)
