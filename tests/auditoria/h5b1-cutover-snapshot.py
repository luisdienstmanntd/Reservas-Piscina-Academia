import subprocess
base=['docker','exec','-i','h5b-pg-synthetic','psql','-X','-q','-A','-t','-U','postgres','-d','h5b1_cutover','-v','ON_ERROR_STOP=1']
a=subprocess.Popen(base,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
a.stdin.write("begin isolation level repeatable read; select count(*) from pg_catalog.pg_class;\n\\echo SNAPSHOT\n");a.stdin.flush();a.stdout.readline();assert a.stdout.readline().strip()=='SNAPSHOT'
m=subprocess.run(['docker','exec','h5b-pg-synthetic','psql','-X','-q','-1','-U','postgres','-d','h5b1_cutover','-v','ON_ERROR_STOP=1','-f','/tmp/h5b1-cutover.sql'],capture_output=True,text=True,timeout=25);assert m.returncode==0,m.stderr
a.stdin.write("insert into public.experience_bookings(experience,day,line,customer,apartment,name,pax) values('cinema','2098-11-01',1,'guest','101','Synthetic',1); commit;\n\\q\n");a.stdin.flush();a.stdin.close();a.wait(timeout=15)
err=a.stderr.read();print('transação com snapshot pré-migration:',a.returncode,err.strip());assert a.returncode != 0
