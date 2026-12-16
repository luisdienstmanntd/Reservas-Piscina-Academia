import datetime,json,subprocess
N='h5b-pg-synthetic'; c=json.loads(subprocess.check_output(['docker','inspect',N],text=True))[0]; assert c['HostConfig']['NetworkMode']=='none' and not c['Mounts'] and not c['HostConfig']['PortBindings']
base=['docker','exec','-i',N,'psql','-X','-q','-A','-t','-U','postgres','-d','h5b1_clean3','-v','ON_ERROR_STOP=1']
def run(sql):
 p=subprocess.run(base,input=sql,text=True,capture_output=True,timeout=10)
 if p.returncode: raise RuntimeError(p.stderr)
 return p.stdout.strip()
for i in range(30):
 first=(datetime.date(2103,1,1)+datetime.timedelta(days=i*2)).isoformat(); second=(datetime.date(2103,1,2)+datetime.timedelta(days=i*2)).isoformat()
 run(f"insert into public.experience_sessions(experience,day,title,start_time,capacity) values ('cinema','{first}','A','19:00',2),('cinema','{second}','B','19:00',2)")
 a=subprocess.Popen(base,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
 try:
  a.stdin.write(f"begin; insert into public.experience_bookings(experience,day,line,customer,apartment,name,pax) values('cinema','{first}',1,'guest','101','synthetic',1);\n\\echo READY\n");a.stdin.flush(); assert a.stdout.readline().strip()=='READY'
  run(f"set statement_timeout='2s'; insert into public.experience_bookings(experience,day,line,customer,apartment,name,pax) values('cinema','{second}',1,'guest','102','synthetic',1)")
  assert a.poll() is None
  a.stdin.write('commit;\n\\q\n');a.stdin.flush();a.wait(timeout=10);assert a.returncode==0
 finally:
  if a.poll() is None:a.kill();a.wait()
print('30/30 sessões independentes progrediram com transação vizinha aberta')
