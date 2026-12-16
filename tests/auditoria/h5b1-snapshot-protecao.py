import subprocess,json
N='h5b-pg-synthetic'; info=json.loads(subprocess.check_output(['docker','inspect',N],text=True))[0]; assert info['HostConfig']['NetworkMode']=='none' and not info['Mounts'] and not info['HostConfig']['PortBindings']
base=['docker','exec','-i',N,'psql','-X','-q','-A','-t','-U','postgres','-d','h5b1_clean3','-v','ON_ERROR_STOP=1']
def run(sql):
 p=subprocess.run(base,input=sql,text=True,capture_output=True,timeout=15)
 if p.returncode: raise RuntimeError(p.stderr)
 return p.stdout.strip()
run("insert into public.experience_sessions(experience,day,title,start_time,capacity) values('cinema','2098-07-01','synthetic','19:00',3)")
a=subprocess.Popen(base,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
a.stdin.write("begin isolation level repeatable read; select count(*) from public.experience_bookings where experience='cinema' and day='2098-07-01';\n\\echo SNAPSHOT\n");a.stdin.flush()
assert a.stdout.readline().strip()=='0'; assert a.stdout.readline().strip()=='SNAPSHOT'
run("insert into public.experience_bookings(experience,day,line,customer,apartment,name,pax) values('cinema','2098-07-01',1,'guest','101','synthetic A',2)")
a.stdin.write("insert into public.experience_bookings(experience,day,line,customer,apartment,name,pax) values('cinema','2098-07-01',2,'guest','102','synthetic B',2); commit;\n\\q\n");a.stdin.flush();a.stdin.close();a.wait(timeout=15)
err=a.stderr.read().strip(); print('snapshot transaction exit:',a.returncode,'stderr:',err); assert a.returncode != 0 and 'serialize' in err
result=run("select sum(b.pax)||'/'||s.capacity from public.experience_bookings b join public.experience_sessions s using(experience,day) where b.experience='cinema' and b.day='2098-07-01' and b.cancelled_at is null group by s.capacity")
print('active persons and capacity:',result); assert result == '2/3'
