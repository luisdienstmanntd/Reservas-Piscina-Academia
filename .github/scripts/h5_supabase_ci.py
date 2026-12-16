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
            fixture = rows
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
                          "cron_definitions": sql(db, """select jsonb_agg(to_jsonb(j) - 'jobid' order by jobname)
                              from cron.job j;"""),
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
            cron = sql(db, """
                select format('select cron.schedule(%L, %L, %L);', jobname, schedule, command)
                from cron.job order by jobid;
            """).encode()
            if not cron:
                raise RuntimeError("Nenhum agendamento na origem")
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
            def fields():
                result = {}
                for table in ("_realtime.extensions", "_realtime.feature_flags", "cron.job",
                              "cron.job_run_details", "storage.migrations", "supabase_functions.migrations",
                              "_realtime.schema_migrations", "realtime.schema_migrations", "_realtime.tenants",
                              "cron.jobid_seq", "cron.runid_seq"):
                    record = ("jsonb_build_object('last_value',last_value,'log_cnt',log_cnt,'is_called',is_called)"
                              if table.endswith("_seq") else "to_jsonb(t)")
                    result[table] = json.loads(sql(db, f"""
                        select coalesce(jsonb_object_agg(k,h),'{{}}') from (
                          select k, md5(jsonb_agg(v order by v)::text) h
                          from {table} t cross join lateral jsonb_each({record}) e(k,v)
                          group by k) x;"""))
                return result

            def compare_fields(label):
                for table, new in fields().items():
                    old = original[table]
                    changed = sorted(k for k in old.keys() | new.keys() if old.get(k) != new.get(k))
                    print(label, table, ",".join(changed) or "same-column-multisets", flush=True)

            def cluster():
                info = json.loads(run(["docker", "inspect", db]))[0]
                folder = sql(db, "show data_directory")
                mounts = [m for m in info["Mounts"] if m["Type"] == "volume"
                          and (folder == m["Destination"] or folder.startswith(m["Destination"] + "/"))]
                if len(mounts) != 1 or mounts[0]["Name"] != db or sql(db,
                        "select count(*) from pg_tablespace where pg_tablespace_location(oid) <> '';") != "0":
                    raise RuntimeError("Volume ou tablespace inesperado")
                return info["Image"], sql(db, "show server_version_num")

            publication_before = sql(db, "select coalesce(jsonb_agg(to_jsonb(p) order by pubname,schemaname,tablename)::text,'[]') from pg_publication_tables p where schemaname in ('_realtime','realtime');")
            physical_rules = {
                "_realtime.extensions": "id inserted_at updated_at",
                "_realtime.tenants": "id inserted_at updated_at",
                "_realtime.feature_flags": "updated_at",
            }
            logical_rules = {
                **physical_rules, "_realtime.feature_flags": "id inserted_at updated_at",
                "storage.migrations": "executed_at", "supabase_functions.migrations": "inserted_at",
                "_realtime.schema_migrations": "inserted_at", "realtime.schema_migrations": "inserted_at",
                "cron.job": "jobid", "cron.jobid_seq": "last_value log_cnt",
                "cron.runid_seq": "is_called log_cnt",
            }

            def canonical(rules):
                # Preserve row associations, multiplicity, tenant_external_id and settings.
                rows = {}
                for table, names in rules.items():
                    omit = ", ".join("'" + name + "'" for name in names.split())
                    record = ("jsonb_build_object('last_value',last_value,'log_cnt',log_cnt,'is_called',is_called)"
                              if table.endswith("_seq") else "to_jsonb(t)")
                    rows[table] = sql(db, f"""select coalesce(jsonb_agg(r order by r)::text,'[]')
                        from (select {record} - array[{omit}]::text[] r from {table} t) x;""")
                return rows

            def allowed_keys(rules):
                keys = set()
                for table in rules:
                    schema_name, name = table.split(".")
                    prefix = ("Name: " + name + "; Type: SEQUENCE SET" if name.endswith("_seq")
                              else "Data for Name: " + name + "; Type: TABLE DATA")
                    header = ("-- " + prefix + "; Schema: " + schema_name + "; Owner: ").encode()
                    keys.update(k for k in before if isinstance(k, tuple) and k[0] == "data"
                                and k[1].startswith(header))
                return keys

            before = snapshot()
            physical_source = canonical(physical_rules)
            logical_source = canonical(logical_rules)
            probe_only = sql(db, """select not exists(select 1 from cron.job_run_details
                where command is distinct from 'insert into public.h5_ci_cron_probe values (1)'
                or status is distinct from 'succeeded');""") == "t"
            original = fields()
            identity = None
            archive = "h5-archive-" + run_id
            run(["docker", "volume", "create", archive])

            def offline(copy):
                if cluster() != identity:
                    raise RuntimeError("Imagem ou versao divergente")
                mark("stop com volume persistente")
                run(["supabase", "stop"], cwd=scratch)
                mark("volume offline")
                run(["docker", "volume", "inspect", db])
                if run(["docker", "ps", "-q", "--filter", "volume=" + db]).strip():
                    raise RuntimeError("Volume em uso")
                mark("tar offline")
                run(["docker", "run", "--rm", "--network", "none", "--user", "0",
                     "-v", db + ":/cluster", "-v", archive + ":/backup",
                     "--entrypoint", "sh", "ubuntu:24.04", "-ec",
                     """cd /cluster
                     test -z "$(find . -name postmaster.pid -print -quit)"
                     test -n "$(find . -name PG_VERSION -print -quit)"
                     test -z "$(find . -type l -print -quit)"
                     """ + ("""tar -cpf /backup/cluster.tar .
                     cd /backup
                     sha256sum cluster.tar > checksum""" if copy else """
                     (cd /backup && sha256sum -c checksum)
                     mkdir /previous
                     find . -mindepth 1 -maxdepth 1 -exec mv -t /previous -- {} +
                     tar -xpf /backup/cluster.tar
                     tar -df /backup/cluster.tar""")])
                mark("reinicio do cluster")
                run(["supabase", "start"], cwd=scratch)
                if cluster() != identity:
                    raise RuntimeError("Cluster incompativel")

            mark("backup fisico offline")
            try:
                identity = cluster()
                offline(True)
            except RuntimeError:
                print("physical backup unavailable", STEP, flush=True)
                identity = None
            mark("novo Supabase local sem migrations da aplicação")
            run(["supabase", "stop", "--no-backup"], cwd=scratch)
            (sb / "migrations").rename(scratch / "source-migrations")
            (sb / "migrations").mkdir()
            run(["supabase", "start"], cwd=scratch)
            if sql(db, "select to_regclass('public.experience_sessions') is null;") != "t":
                raise RuntimeError("Destino não está vazio")
            mark("psql transacional local")
            script = b"\n".join([roles, schema, api_acl, b"SET session_replication_role = replica;", data, history_schema, history, b"SET session_replication_role = origin;", cron])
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
            for item in errors:
                print("H5 diff", item, flush=True)
            compare_fields("logical")
            logical_keys = allowed_keys(logical_rules) | {"cron"}
            if probe_only and sql(db, "select count(*) from cron.job_run_details;") == "0":
                logical_keys |= allowed_keys(["cron.job_run_details"])
            unexpected = [k for k in before.keys() | after.keys()
                          if before.get(k) != after.get(k) and k not in logical_keys]
            logical_ok = (not unexpected and "fixture" not in errors
                          and canonical(logical_rules) == logical_source)
            print("logical baseline equivalent", logical_ok, flush=True)
            STAGE = "recuperacao fisica"
            mark("restauracao offline e conferencia SHA256")
            if identity is None:
                raise RuntimeError("Backup fisico indisponivel")
            offline(False)
            mark("inventario fisico")
            restored = snapshot()
            compare_fields("physical")
            equivalent = canonical(physical_rules) == physical_source
            print("physical row associations equivalent", equivalent, flush=True)
            different = [k for k in before.keys() | restored.keys() if before.get(k) != restored.get(k)]
            for key in different:
                print("physical diff", str(key)[:160], flush=True)
            if sql(db, acl_query).encode() != api_acl:
                raise RuntimeError("ACL fisica divergente")
            if sql(db, "select coalesce(jsonb_agg(to_jsonb(p) order by pubname,schemaname,tablename)::text,'[]') from pg_publication_tables p where schemaname in ('_realtime','realtime');") != publication_before:
                raise RuntimeError("Publicacao Realtime divergente")
            print("physical differences", len(different), flush=True)
            mark("login restaurado e API")
            code, login = request(base, "/auth/v1/token?grant_type=password", anon, body={
                "email": "h5-ci@example.com", "password": "Synthetic-H5-ci-Only-42!"})
            if code != 200 or not login.get("access_token") or login["user"]["id"] != session["user"]["id"]:
                raise RuntimeError("Login restaurado divergente")
            if request(base, path, service) != (200, fixture):
                raise RuntimeError("Fixture divergente")
            for token in (None, login["access_token"]):
                code, rows = request(base, path, anon, token=token)
                if code not in (401, 403) and not (code == 200 and rows == []):
                    raise RuntimeError("Isolamento divergente")
            print("physical Auth/API OK", flush=True)
            for file in files:
                mark("physical " + file.name)
                run(["docker", "exec", "-i", db, "psql", "-X", "-U", "postgres",
                     "-d", "postgres", "-v", "ON_ERROR_STOP=1"], data=file.read_bytes())
                print(STEP, "OK", flush=True)
            mark("cron restaurado")
            if before["cron_definitions"] != restored["cron_definitions"]:
                raise RuntimeError("Definicoes divergentes")
            ids = sql(db, """select cron.schedule('probe-' || jobname, '* * * * *', command)
                from cron.job where active and username=current_user and database=current_database()
                and jobname in ('lgpd_anonymize_reservations','clear_stay_guest_contact','cleanup_orphan_stays');""").split()
            if len(ids) != 3 or not all(i.isdigit() for i in ids):
                raise RuntimeError("Inventario cron divergente")
            for _ in range(90):
                if sql(db, f"""select count(distinct jobid) from cron.job_run_details
                        where jobid in ({','.join(ids)}) and status='succeeded';""") == "3":
                    break
                time.sleep(2)
            else:
                raise RuntimeError("Cron restaurado sem tres sucessos")
            print("physical cron 3/3 OK", flush=True)
            mark("decisao dos gates")
            with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf8") as output:
                print("strict=" + ("different" if different or errors else "equal"), file=output)
            if not logical_ok or not equivalent or set(different) - allowed_keys(physical_rules):
                raise RuntimeError("Divergencia fora do contrato de recuperacao")
            print("H5 operacional aprovada. Igualdade integral em check separado.")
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
