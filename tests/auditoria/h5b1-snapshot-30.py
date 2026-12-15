from pathlib import Path
from datetime import date,timedelta
import subprocess,sys,tempfile
s=Path('tests/auditoria/h5b1-snapshot-protecao.py').read_text(encoding='utf8')
for i in range(30):
 day=(date(2106,1,1)+timedelta(days=i)).isoformat()
 text=s.replace('2098-07-01',day)
 p=subprocess.run([sys.executable,'-c',text],capture_output=True,text=True,timeout=30)
 if p.returncode: print('FAIL',i,p.stderr,p.stdout,flush=True);sys.exit(1)
print('C10 REPEATABLE READ: 30/30 snapshots antigos rejeitados e ocupação preservada',flush=True)
