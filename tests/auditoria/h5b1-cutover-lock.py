import subprocess,time
N='h5b-pg-synthetic';base=['docker','exec','-i',N,'psql','-X','-q','-A','-t','-U','postgres','-d','h5b1_cutover_lock','-v','ON_ERROR_STOP=1']
a=subprocess.Popen(base,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
a.stdin.write('begin; select count(*) from public.experience_bookings;\n\\echo HOLD\n');a.stdin.flush();a.stdout.readline();assert a.stdout.readline().strip()=='HOLD'
b=subprocess.Popen(['docker','exec','-e','PGAPPNAME=h5b1_cutover_lock',N,'psql','-X','-q','-1','-U','postgres','-d','h5b1_cutover_lock','-v','ON_ERROR_STOP=1','-f','/tmp/h5b1-cutover.sql'],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
try:
 deadline=time.monotonic()+15;blocked=False
 while time.monotonic()<deadline:
  p=subprocess.run(base,input="select count(*) from pg_stat_activity where application_name='h5b1_cutover_lock' and wait_event_type='Lock';",text=True,capture_output=True)
  if p.stdout.strip()=='1':blocked=True;break
  if b.poll() is not None:break
  time.sleep(.1)
 assert blocked,'migration não apresentou espera de lock'
 a.stdin.write('commit;\n\\q\n');a.stdin.flush();a.wait(timeout=10);b.wait(timeout=30)
 assert b.returncode==0,b.stderr.read()
 print('migration aguardou transação em tabela de experiência e concluiu após commit')
finally:
 for p in (a,b):
  if p.poll() is None:p.kill();p.wait()
