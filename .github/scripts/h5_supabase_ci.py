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
    socket = ["-h", "/tmp"] if container.startswith("h5-restore-") else []
    return run(["docker", "exec", "-i", container, "psql", "-X", *socket, "-U",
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
    restore = "h5-restore-" + run_id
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
            # Novo cluster, sem rede. Nenhum dump é enviado como artefato.
            mark("identificação da imagem PostgreSQL")
            image = run(["docker", "inspect", "-f", "{{.Config.Image}}", db]).decode().strip()
            mark("configuração PostgreSQL")
            preload = sql(db, "show shared_preload_libraries;")
            mark("backup sintético de papéis")
            globals_sql = run(["docker", "exec", db, "pg_dumpall", "-U", "postgres",
                               "--globals-only", "--no-role-passwords"])
            postgres_role_sql = []
            filtered_globals = []
            membership_entries = []
            for line in globals_sql.splitlines(keepends=True):
                # A CLI creates this login role only to access its local stack. Its
                # GRANTED BY supabase_admin membership is intentionally nonportable.
                if re.search(rb'(?i)\bcli_login_postgres\b', line):
                    continue
                if re.match(rb'(?i)^CREATE ROLE (?:"postgres"|postgres)(?:\s|;)', line):
                    continue
                if re.match(rb'(?i)^ALTER ROLE (?:"postgres"|postgres)(?:\s|;)', line):
                    postgres_role_sql.append(line)
                    continue
                membership = re.match(
                    rb'(?is)^\s*GRANT\s+(?:"([^"\r\n]+)"|([^\s,;]+))\s+TO\s+'
                    rb'(?:"([^"\r\n]+)"|([^\s,;]+))(.*?)\s*;\s*$', line)
                if membership:
                    role = (membership.group(1) or membership.group(2)).decode()
                    member = (membership.group(3) or membership.group(4)).decode()
                    options = membership.group(5)
                    grantor_match = re.search(
                        rb'(?i)\bGRANTED BY\s+(?:"([^"\r\n]+)"|([^\s;]+))', options)
                    grantor = ((grantor_match.group(1) or grantor_match.group(2)).decode()
                               if grantor_match else "postgres")
                    if grantor == "supabase_admin":
                        # Supabase does not let postgres impersonate supabase_admin.
                        # Re-create the same membership/options as postgres; only
                        # grantor metadata changes, not effective permissions.
                        line = re.sub(
                            rb'(?i)\s+GRANTED BY\s+(?:"supabase_admin"|supabase_admin)(?=\s*;)',
                            b"", line)
                        grantor = "postgres"
                    admin_option = bool(re.search(
                        rb'(?i)\bWITH\s+ADMIN\s+OPTION\b|\bADMIN\s+TRUE\b', options))
                    membership_entries.append((role, member, grantor, admin_option, line))
                    continue
                filtered_globals.append(line)
            globals_sql = b"".join(filtered_globals)
            mark("backup sintético da base")
            dump = run(["docker", "exec", db, "pg_dump", "-U", "postgres", "-Fc", "postgres"])
            mark("inicialização do cluster de restauração")
            run(["docker", "run", "-d", "--name", restore, "--network", "none",
                 "--user", "postgres", "--entrypoint", "sh", image, "-c",
                 'set -eu; initdb -D /tmp/h5data -A trust -U postgres >/dev/null; '
                 'exec postgres -D /tmp/h5data -c listen_addresses= '
                 '-c unix_socket_directories=/tmp -c shared_preload_libraries="$1" '
                 '-c cron.database_name=postgres -c cron.launch_active_jobs=off',
                 "sh", preload])
            try:
                mark("espera do cluster de restauração")
                for _ in range(60):
                    try:
                        sql(restore, "select 1;")
                        break
                    except RuntimeError:
                        time.sleep(2)
                else:
                    raise RuntimeError("Cluster de restauração indisponível")
                mark("restauração dos papéis e permissões globais")
                run(["docker", "exec", "-i", restore, "psql", "-X", "-h", "/tmp", "-U", "postgres",
                     "-d", "postgres", "-v", "ON_ERROR_STOP=1", "--echo-errors"], data=globals_sql)
                if membership_entries:
                    pending = membership_entries.copy()
                    ordered = []
                    admin_memberships = set()
                    while pending:
                        index = next((i for i, entry in enumerate(pending)
                                      if entry[2] == "postgres" or
                                      (entry[0], entry[2]) in admin_memberships), None)
                        if index is None:
                            raise RuntimeError("Grantor sem ADMIN OPTION restaurável no grafo de papéis")
                        entry = pending.pop(index)
                        ordered.append(entry)
                        if entry[3]:
                            admin_memberships.add((entry[0], entry[1]))
                    role_grants = bytearray()
                    for entry in ordered:
                        if entry[2] != "postgres":
                            grantor = entry[2].replace('"', '""').encode()
                            role_grants.extend(b'SET SESSION AUTHORIZATION "' + grantor + b'";\n')
                        role_grants.extend(entry[4])
                        if entry[2] != "postgres":
                            role_grants.extend(b"RESET SESSION AUTHORIZATION;\n")
                    mark("restauração topológica das associações e grantors")
                    run(["docker", "exec", "-i", restore, "psql", "-X", "-h", "/tmp", "-U", "postgres",
                         "-d", "postgres", "-v", "ON_ERROR_STOP=1", "--echo-errors"],
                        data=bytes(role_grants))
                # initdb supplies the empty public schema; retain it because the
                # portable dump contains application objects but not its bootstrap DDL.
                mark("preparação do schema público descartável")
                mark("restauração da base, ACLs e objetos")
                run(["docker", "exec", "-i", restore, "pg_restore", "-h", "/tmp", "-U", "postgres",
                     "-d", "postgres", "--exit-on-error"], data=dump)
                # Inclui objetos, ACLs e dados dos schemas de aplicação e serviços.
                def schema_dump(container):
                    socket = ["-h", "/tmp"] if container == restore else []
                    raw = run(["docker", "exec", container, "pg_dump", *socket, "-U", "postgres",
                               "--schema-only", "postgres"])
                    raw = re.sub(rb"(?m)^\\(?:un)?restrict .*\r?\n", b"", raw)
                    return raw
                def schema_summary(raw):
                    lines = raw.decode("utf-8", "replace").splitlines()
                    return {
                        "lines": len(lines),
                        "create": sum(bool(re.match(r"^CREATE\s", line, re.I)) for line in lines),
                        "grant": sum(bool(re.match(r"^\s*(?:GRANT|REVOKE)\b", line, re.I)) for line in lines),
                        "owner": sum(" OWNER TO " in line.upper() for line in lines),
                        "default_acl": sum("ALTER DEFAULT PRIVILEGES" in line.upper() for line in lines),
                        "comment": sum(bool(re.match(r"^COMMENT ON ", line, re.I)) for line in lines),
                    }
                mark("comparação do schema e privilégios restaurados")
                source_schema, restored_schema = schema_dump(db), schema_dump(restore)
                if source_schema != restored_schema:
                    source_summary, restored_summary = schema_summary(source_schema), schema_summary(restored_schema)
                    differences = [f"{key}:{source_summary[key]}->{restored_summary[key]}"
                                   for key in source_summary if source_summary[key] != restored_summary[key]]
                    def grant_classes(raw):
                        result = {}
                        for line in raw.decode("utf-8", "replace").splitlines():
                            if not re.match(r"^\s*GRANT\b", line, re.I):
                                continue
                            match = re.match(r"(?i)^\s*GRANT\s+.+?\s+ON\s+(ALL\s+)?([A-Z ]+?)\s+", line)
                            category = ("ON_" + ("ALL_" if match.group(1) else "") +
                                        re.sub(r"\s+", "_", match.group(2))) if match else "ROLE_OR_OTHER"
                            result[category] = result.get(category, 0) + 1
                        return result
                    source_grants, restored_grants = grant_classes(source_schema), grant_classes(restored_schema)
                    grant_differences = [f"acl_{key}:{source_grants.get(key, 0)}->{restored_grants.get(key, 0)}"
                                         for key in sorted(source_grants.keys() | restored_grants.keys())
                                         if source_grants.get(key, 0) != restored_grants.get(key, 0)]
                    differences.extend(grant_differences[:12])
                    detail = ",".join(differences) if differences else "SQL definitions differ"
                    raise RuntimeError("Schema/permissões divergentes (" + detail + ")")
                def data_fingerprint(container):
                    socket = ["-h", "/tmp"] if container == restore else []
                    raw = run(["docker", "exec", container, "pg_dump", *socket,
                               "-U", "postgres", "--data-only", "postgres"])
                    raw = re.sub(rb"(?m)^\\(?:un)?restrict .*\r?\n", b"", raw)
                    return hashlib.sha256(raw).hexdigest()
                mark("comparação dos dados restaurados")
                if data_fingerprint(db) != data_fingerprint(restore):
                    raise RuntimeError("Dados divergentes após restauração")
                mark("comparação da tabela Auth restaurada")
                if sql(restore, "select count(*) from auth.users;") != sql(db, "select count(*) from auth.users;"):
                    raise RuntimeError("Dados Auth divergentes")
                mark("verificação dos dados sintéticos restaurados")
                if sql(restore, "select count(*) from public.experience_sessions where day='2099-01-01';") != "1":
                    raise RuntimeError("Dados de aplicação divergentes")
                # O papel-alvo pode perder CREATEROLE ou SUPERUSER. Aplicá-lo após
                # a restauração e as comparações para preservar o poder administrativo
                # usado temporariamente pelo processo de recuperação.
                mark("restauração final dos atributos dos papéis grantors")
                if postgres_role_sql:
                    run(["docker", "exec", "-i", restore, "psql", "-X", "-h", "/tmp", "-U", "postgres",
                         "-d", "postgres", "-v", "ON_ERROR_STOP=1"],
                        data=b"".join(postgres_role_sql))
                def role_fingerprint(container):
                    socket = ["-h", "/tmp"] if container == restore else []
                    return sql(container, """select coalesce(jsonb_agg(
                        jsonb_build_array(rolname, rolsuper, rolinherit, rolcreaterole,
                          rolcreatedb, rolcanlogin, rolreplication, rolconnlimit,
                          rolbypassrls, rolconfig)
                        order by rolname)::text, '[]')
                        from pg_roles where rolname <> 'cli_login_postgres';""")
                mark("comparação dos atributos dos papéis restaurados")
                if role_fingerprint(db) != role_fingerprint(restore):
                    raise RuntimeError("Atributos de papéis divergentes após restauração")
                def membership_fingerprint(container):
                    return sql(container, """select coalesce(jsonb_agg(
                        jsonb_build_array(r.rolname, m.rolname,
                          am.admin_option, am.inherit_option, am.set_option)
                        order by r.rolname, m.rolname,
                          am.admin_option, am.inherit_option, am.set_option)::text, '[]')
                        from pg_auth_members am
                        join pg_roles r on r.oid = am.roleid
                        join pg_roles m on m.oid = am.member
                        where r.rolname <> 'cli_login_postgres'
                          and m.rolname <> 'cli_login_postgres';""")
                mark("comparação dos vínculos de papéis restaurados")
                if membership_fingerprint(db) != membership_fingerprint(restore):
                    raise RuntimeError("Vínculos de papéis divergentes após restauração")
            finally:
                subprocess.run(["docker", "rm", "-f", restore], capture_output=True)
            print("H5: 32 migrations, 8 regressões SQL, Auth/API, cron e restauração do banco aprovados.")
        finally:
            subprocess.run(["docker", "rm", "-f", restore], capture_output=True)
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
