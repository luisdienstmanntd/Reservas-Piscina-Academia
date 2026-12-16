"""Gate H5 em runner efêmero. Nunca recebe credenciais de projeto hospedado."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
STAGE = "preparação"
STEP = "setup"


def mark(step):
    global STEP
    STEP = step


def safe_error(stderr):
    lines = stderr.decode("utf-8", "replace").splitlines()
    for index, line in enumerate(lines):
        match = re.search(r"\b(?:ERROR|FATAL):\s*(.*)", line)
        if match:
            message = match.group(1)
            message = re.sub(
                r"(?i)\b(password|token|secret|service_role_key)\b(?:\s*[:=]\s*|\s+)\S+",
                r"\1=[redacted]", message)
            # Report only SQL command kind and role identifiers, never raw SQL.
            for context in lines[index + 1:index + 5]:
                statement = re.search(r"(?:LINE\s+\d+:|STATEMENT:)\s*(.*)", context)
                if not statement:
                    continue
                sql_line = statement.group(1).split(";", 1)[0]
                role_grant = re.search(
                    r'(?i)^\s*GRANT\s+(?:"([^"\r\n]+)"|([\w]+))\s+TO\s+'
                    r'(?:"([^"\r\n]+)"|([\w]+)).*?\bGRANTED BY\s+'
                    r'(?:"([^"\r\n]+)"|([\w]+))\s*$', sql_line)
                if role_grant:
                    granted_role = role_grant.group(1) or role_grant.group(2)
                    member = role_grant.group(3) or role_grant.group(4)
                    grantor = role_grant.group(5) or role_grant.group(6)
                    message += (f"; role membership role={granted_role}, "
                                f"member={member}, grantor={grantor}")
                elif re.match(r"(?i)^\s*(?:GRANT|REVOKE)\b", sql_line):
                    message += "; failed SQL command=GRANT/REVOKE"
                break
            return message[:240]
    return ""


def run(args, *, cwd=None, data=None):
    env = {k: v for k, v in os.environ.items() if not k.startswith("SUPABASE_")}
    result = subprocess.run(args, cwd=cwd, input=data, capture_output=True, env=env)
    if result.returncode:
        detail = safe_error(result.stderr)
        suffix = "; " + detail if detail else ""
        raise RuntimeError(f"{STEP} retornou código {result.returncode}{suffix}")
    return result.stdout


def sql(container, query):
    return run(["docker", "exec", "-i", container, "psql", "-X", "-U",
                "postgres", "-d", "postgres", "-At", "-v", "ON_ERROR_STOP=1"],
               data=query.encode()).decode().strip()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise RuntimeError("Redirecionamento HTTP recusado")


def request(base, path, key, *, token=None, body=None):
    headers = {"apikey": key, "Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    elif key.startswith("eyJ"):
        headers["Authorization"] = "Bearer " + key
    req = urllib.request.Request(base + path, headers=headers,
                                 data=json.dumps(body).encode() if body else None)
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    try:
        with opener.open(req, timeout=30) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        return error.code, None


def main():
    global STAGE
    # Um runner hospedado novo evita reutilizar volumes ou portas locais do operador.
    if os.environ.get("GITHUB_ACTIONS") != "true":
        raise RuntimeError("Execução permitida somente no runner GitHub Actions")
    run_id = os.environ["GITHUB_RUN_ID"] + "-" + os.environ["GITHUB_RUN_ATTEMPT"]
    project = "h5-" + run_id
    db = "supabase_db_" + project
    with tempfile.TemporaryDirectory(prefix="h5-supabase-") as tmp:
        scratch = Path(tmp)
        sb = scratch / "supabase"
        sb.mkdir()
        config = (ROOT / "supabase/config.toml").read_text(encoding="utf-8-sig")
        config, count = re.subn(r'(?m)^project_id\s*=.*$', f'project_id = "{project}"', config)
        if count != 1:
            raise RuntimeError("Identidade do projeto local ambígua")
        config = config.replace("[inbucket]", "[local_smtp]")
        (sb / "config.toml").write_text(config, encoding="utf-8")
        shutil.copytree(ROOT / "supabase/migrations", sb / "migrations")
        if len(list((sb / "migrations").glob("*.sql"))) != 32:
            raise RuntimeError("Esperadas 32 migrations")
        try:
            STAGE = "inicialização Supabase"
            mark("supabase start")
            run(["supabase", "start"], cwd=scratch)
            STAGE = "replay de migrations"
            mark("supabase db reset")
            run(["supabase", "db", "reset", "--no-seed"], cwd=scratch)
            mark("contagem das migrations")
            if sql(db, "select count(*) from supabase_migrations.schema_migrations;") != "32":
                raise RuntimeError("Histórico de migrations divergente")
            STAGE = "regressões SQL existentes"
            files = sorted((ROOT / "tests/auditoria").glob("h5b1-*.sql"))
            files = [p for p in files if "-red" not in p.name]
            if len(files) != 8:
                raise RuntimeError("Inventário SQL divergente")
            for file in files:
                mark("regressão SQL " + file.name)
                run(["docker", "exec", "-i", db, "psql", "-X", "-U", "postgres",
                     "-d", "postgres", "-v", "ON_ERROR_STOP=1"],
                    data=file.read_bytes())

            STAGE = "Auth e API locais"
            mark("supabase status")
            status = json.loads(run(["supabase", "status", "-o", "json"], cwd=scratch))
            base = status["API_URL"].rstrip("/")
            url = urllib.parse.urlsplit(base)
            if url.scheme != "http" or url.hostname not in ("127.0.0.1", "localhost") or url.port != 54321:
                raise RuntimeError("API fora do endereço local esperado")
            anon, service = status["ANON_KEY"], status["SERVICE_ROLE_KEY"]
            mark("cadastro Auth local")
            code, session = request(base, "/auth/v1/signup", anon, body={
                "email": "h5-ci@example.com", "password": "Synthetic-H5-ci-Only-42!"})
            if code not in (200, 201) or not session or not session.get("access_token"):
                raise RuntimeError("Cadastro local não gerou sessão")
            mark("fixture sintética de API")
            sql(db, """insert into public.experience_sessions
                (experience,day,title,start_time,capacity)
                values ('cinema','2099-01-01','H5 CI','19:00',3);""")
            path = "/rest/v1/experience_sessions?experience=eq.cinema&day=eq.2099-01-01"
            mark("acesso service_role pela API local")
            code, rows = request(base, path, service)
            if code != 200 or len(rows) != 1:
                raise RuntimeError("Leitura service_role falhou")
            for token in (None, session["access_token"]):
                mark("isolamento da API para anon e authenticated")
                code, rows = request(base, path, anon, token=token)
                if code not in (401, 403) and not (code == 200 and rows == []):
                    raise RuntimeError("Leitura privada exposta")

            STAGE = "cron real"
            mark("agendamento cron temporário")
            sql(db, """create table public.h5_ci_cron_probe (id integer);
                select cron.schedule('h5-ci-probe','* * * * *',
                'insert into public.h5_ci_cron_probe values (1)');""")
            try:
                for _ in range(100):
                    if sql(db, "select count(*) from public.h5_ci_cron_probe;") != "0":
                        break
                    time.sleep(2)
                else:
                    raise RuntimeError("Cron não executou no prazo")
            finally:
                mark("limpeza do cron temporário")
                sql(db, "select cron.unschedule('h5-ci-probe'); drop table public.h5_ci_cron_probe;")

            STAGE = "restauração integral do banco"
            def role_fingerprint(container):
                return sql(container, """select coalesce(jsonb_agg(
                    jsonb_build_array(rolname, rolsuper, rolinherit, rolcreaterole,
                      rolcreatedb, rolcanlogin, rolreplication, rolconnlimit,
                      rolbypassrls, rolconfig)
                    order by rolname)::text, '[]')
                    from pg_roles where rolname <> 'cli_login_postgres';""")
            def membership_fingerprint(container):
                return sql(container, """select coalesce(jsonb_agg(
                    jsonb_build_array(r.rolname, m.rolname, am.grantor::regrole::text,
                      am.admin_option, am.inherit_option, am.set_option)
                    order by r.rolname, m.rolname, am.grantor::regrole::text,
                      am.admin_option, am.inherit_option, am.set_option)::text, '[]')
                    from pg_auth_members am
                    join pg_roles r on r.oid = am.roleid
                    join pg_roles m on m.oid = am.member
                    where r.rolname <> 'cli_login_postgres'
                      and m.rolname <> 'cli_login_postgres';""")

            # https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
            def backup(name, *flags):
                mark("supabase db dump local " + name)
                path = scratch / (name + ".sql")
                run(["supabase", "db", "dump", "--local", "-f", str(path), *flags], cwd=scratch)
                return path.read_bytes()

            def snapshot():
                result = {"roles": role_fingerprint(db), "memberships": membership_fingerprint(db),
                          "cron": sql(db, "select jsonb_agg(to_jsonb(j) order by jobid) from cron.job j;"),
                          "auth": sql(db, "select count(*) from auth.users;")}
                for kind in ("schema", "data"):
                    raw = run(["docker", "exec", db, "pg_dump", "-U", "postgres",
                               "--" + kind + "-only", "postgres"])
                    raw = re.sub(rb"(?m)^\\(?:un)?restrict .*\r?\n", b"", raw)
                    # Object order can depend on OIDs. Keep every section and duplicate.
                    sections = {}
                    for part in re.split(rb"(?m)(?=^--\n-- (?:Data for )?Name: )", raw):
                        header = part.split(b"\n", 2)[1] if part.startswith(b"--\n-- ") else b""
                        key = (kind, header)
                        sections.setdefault(key, []).append(hashlib.sha256(part).digest())
                    result.update({key: sorted(values) for key, values in sections.items()})
                return result

            roles = backup("roles", "--role-only")
            roles = re.sub(rb'(?im)^GRANT "postgres" TO "cli_login_postgres" WITH INHERIT FALSE GRANTED BY "supabase_admin";\r?$', b'', roles)
            schema = backup("schema")
            data = backup("data", "--data-only", "--use-copy", "-x", "storage.buckets_vectors",
                          "-x", "storage.vector_indexes")
            history_schema = backup("history_schema", "--schema", "supabase_migrations")
            history = backup("history", "--schema", "supabase_migrations", "--data-only", "--use-copy")
            # Preserve cron data and sequences omitted by the general CLI export.
            mark("backup complementar do cron")
            full_data = run(["docker", "exec", db, "pg_dump", "-U", "postgres",
                             "--data-only", "postgres"])
            # Extension-owned tables are not reliably selected by a schema filter.
            # Use their exact COPY and setval statements from the complete dump.
            cron = b"\n".join(re.findall(
                rb"(?ms)^COPY cron\.(?:job|job_run_details) .*?^\\\.$|^SELECT pg_catalog\.setval\('cron\.(?:jobid_seq|runid_seq)'[^\n]+",
                full_data))
            if b"COPY cron.job " not in cron or b"COPY cron.job_run_details " not in cron:
                raise RuntimeError("Backup cron incompleto")
            if re.search(rb'(?m)^COPY "?cron"?\.', data):
                raise RuntimeError("CLI já inclui dados cron")
            # Fresh Supabase projects apply default grants when creating public objects.
            # Reconstruct the three API roles' explicit ACLs from the source catalog.
            mark("backup dos privilégios de API")
            acl_query = """
                with objects as (
                  select case when relkind='S' then 'SEQUENCE ' else 'TABLE ' end ||
                    format('public.%I', relname) as obj, relacl as acl
                  from pg_class where relnamespace='public'::regnamespace
                    and relkind in ('r','p','v','m','S') and relowner='postgres'::regrole
                  union all
                  select 'FUNCTION public.' || quote_ident(proname) || '(' ||
                    pg_get_function_identity_arguments(oid) || ')', proacl
                  from pg_proc where pronamespace='public'::regnamespace
                    and prokind='f' and proowner='postgres'::regrole
                ), commands as (
                  select obj, 1 as phase, format('REVOKE ALL ON %s FROM anon, authenticated, service_role;', obj) as stmt
                  from objects
                  union all
                  select obj, 2, format('GRANT %s ON %s TO %I%s;', privilege_type, obj, rolname,
                    case when is_grantable then ' WITH GRANT OPTION' else '' end)
                  from objects cross join lateral aclexplode(acl)
                  join pg_roles on oid=grantee
                  where rolname in ('anon','authenticated','service_role')
                  union all
                  select format('TABLE public.%I', c.relname), 3,
                    format('GRANT %s (%I) ON TABLE public.%I TO %I%s;', privilege_type,
                      a.attname, c.relname, r.rolname, case when is_grantable then ' WITH GRANT OPTION' else '' end)
                  from pg_class c join pg_attribute a on a.attrelid=c.oid
                  cross join lateral aclexplode(a.attacl)
                  join pg_roles r on r.oid=grantee
                  where c.relnamespace='public'::regnamespace and c.relowner='postgres'::regrole
                    and r.rolname in ('anon','authenticated','service_role')
                ) select stmt from commands order by obj, phase, stmt;
            """
            api_acl = sql(db, acl_query).encode()
            mark("inventário de origem")
            before = snapshot()
            mark("novo Supabase local sem migrations da aplicação")
            run(["supabase", "stop", "--no-backup"], cwd=scratch)
            (sb / "migrations").rename(scratch / "source-migrations")
            (sb / "migrations").mkdir()
            run(["supabase", "start"], cwd=scratch)
            if sql(db, "select to_regclass('public.experience_sessions') is null;") != "t":
                raise RuntimeError("Destino não está vazio")
            mark("psql transacional local")
            script = b"\n".join([roles, schema, api_acl, b"SET session_replication_role = replica;", data, cron, history_schema, history])
            run(["docker", "exec", "-i", db, "psql", "-X", "-U", "postgres", "-d", "postgres",
                 "--single-transaction", "-v", "ON_ERROR_STOP=1", "-f", "-"], data=script)
            mark("comparação integral pós-restauração")
            after = snapshot()
            if sql(db, acl_query).encode() != api_acl:
                raise RuntimeError("Privilégios de API divergentes no catálogo")
            errors = []
            for key in sorted(before.keys() | after.keys(), key=str):
                if before.get(key) == after.get(key):
                    continue
                if isinstance(key, tuple):
                    # Only object metadata from pg_dump headers. Never emit rows or SQL.
                    label = key[0] + " " + key[1].decode("utf8", "replace").split("; Owner:")[0]
                    errors.append(label[:180])
                else:
                    errors.insert(0, key)
            if sql(db, "select count(*) from public.experience_sessions where day='2099-01-01';") != "1":
                errors.insert(0, "fixture")
            if errors:
                for item in errors:
                    print("H5 diff", item, flush=True)
                raise RuntimeError(f"{len(errors)} divergências após restauração")
            print("H5: 32 migrations, 8 regressões SQL, Auth/API, cron e restauração do banco aprovados.")
        finally:
            subprocess.run(["supabase", "stop", "--no-backup"], cwd=scratch, capture_output=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # Não imprimir saídas do CLI, dumps, chaves ou respostas de autenticação.
        detail = (str(error)[:300] if isinstance(error, (RuntimeError, TypeError))
                  else type(error).__name__)
        raise SystemExit("H5: falha em " + STAGE + " / " + STEP + " (" +
                         detail + "); homologação pendente.")
