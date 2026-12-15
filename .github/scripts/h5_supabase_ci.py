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


def run(args, *, cwd=None, data=None):
    env = {k: v for k, v in os.environ.items() if not k.startswith("SUPABASE_")}
    result = subprocess.run(args, cwd=cwd, input=data, capture_output=True, env=env)
    if result.returncode:
        raise RuntimeError(f"{STAGE}: comando falhou ({result.returncode})")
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
            run(["supabase", "start"], cwd=scratch)
            STAGE = "replay de migrations"
            run(["supabase", "db", "reset", "--no-seed"], cwd=scratch)
            if sql(db, "select count(*) from supabase_migrations.schema_migrations;") != "32":
                raise RuntimeError("Histórico de migrations divergente")
            STAGE = "regressões SQL existentes"
            files = sorted((ROOT / "tests/auditoria").glob("h5b1-*.sql"))
            files = [p for p in files if "-red" not in p.name]
            if len(files) != 8:
                raise RuntimeError("Inventário SQL divergente")
            for file in files:
                run(["docker", "exec", "-i", db, "psql", "-X", "-U", "postgres",
                     "-d", "postgres", "-v", "ON_ERROR_STOP=1"],
                    data=file.read_bytes())

            STAGE = "Auth e API locais"
            status = json.loads(run(["supabase", "status", "-o", "json"], cwd=scratch))
            base = status["API_URL"].rstrip("/")
            url = urllib.parse.urlsplit(base)
            if url.scheme != "http" or url.hostname not in ("127.0.0.1", "localhost") or url.port != 54321:
                raise RuntimeError("API fora do endereço local esperado")
            anon, service = status["ANON_KEY"], status["SERVICE_ROLE_KEY"]
            code, session = request(base, "/auth/v1/signup", anon, body={
                "email": "h5-ci@example.com", "password": "Synthetic-H5-ci-Only-42!"})
            if code not in (200, 201) or not session or not session.get("access_token"):
                raise RuntimeError("Cadastro local não gerou sessão")
            sql(db, """insert into public.experience_sessions
                (experience,day,title,start_time,capacity)
                values ('cinema','2099-01-01','H5 CI','19:00',3);""")
            path = "/rest/v1/experience_sessions?experience=eq.cinema&day=eq.2099-01-01"
            code, rows = request(base, path, service)
            if code != 200 or len(rows) != 1:
                raise RuntimeError("Leitura service_role falhou")
            for token in (None, session["access_token"]):
                code, rows = request(base, path, anon, token=token)
                if code not in (401, 403) and not (code == 200 and rows == []):
                    raise RuntimeError("Leitura privada exposta")

            STAGE = "cron real"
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
                sql(db, "select cron.unschedule('h5-ci-probe'); drop table public.h5_ci_cron_probe;")

            STAGE = "restauração integral do banco"
            # Novo cluster, sem rede. Nenhum dump é enviado como artefato.
            image = run(["docker", "inspect", "-f", "{{.Config.Image}}", db]).decode().strip()
            preload = sql(db, "show shared_preload_libraries;")
            globals_sql = run(["docker", "exec", db, "pg_dumpall", "-U", "postgres",
                               "--globals-only", "--no-role-passwords"])
            globals_sql = re.sub(rb"(?m)^CREATE ROLE postgres;\r?\n", b"", globals_sql)
            dump = run(["docker", "exec", db, "pg_dump", "-U", "postgres", "-Fc", "postgres"])
            run(["docker", "run", "-d", "--name", restore, "--network", "none",
                 "--user", "postgres", "--entrypoint", "sh", image, "-c",
                 'set -eu; initdb -D /tmp/h5data -A trust -U postgres >/dev/null; '
                 'exec postgres -D /tmp/h5data -c listen_addresses= '
                 '-c unix_socket_directories=/tmp -c shared_preload_libraries="$1" '
                 '-c cron.database_name=postgres -c cron.launch_active_jobs=off',
                 "sh", preload])
            try:
                for _ in range(60):
                    try:
                        sql(restore, "select 1;")
                        break
                    except RuntimeError:
                        time.sleep(2)
                else:
                    raise RuntimeError("Cluster de restauração indisponível")
                run(["docker", "exec", "-i", restore, "psql", "-X", "-h", "/tmp", "-U", "postgres",
                     "-d", "postgres", "-v", "ON_ERROR_STOP=1"], data=globals_sql)
                sql(restore, "drop schema if exists public cascade;")
                run(["docker", "exec", "-i", restore, "pg_restore", "-h", "/tmp", "-U", "postgres",
                     "-d", "postgres", "--exit-on-error"], data=dump)
                # Inclui objetos, ACLs e dados dos schemas de aplicação e serviços.
                def fingerprint(container):
                    socket = ["-h", "/tmp"] if container == restore else []
                    raw = run(["docker", "exec", container, "pg_dump", *socket, "-U", "postgres",
                               "--schema-only", "postgres"])
                    raw = re.sub(rb"(?m)^\\(?:un)?restrict .*\r?\n", b"", raw)
                    return hashlib.sha256(raw).hexdigest()
                if fingerprint(db) != fingerprint(restore):
                    raise RuntimeError("Schema ou permissões divergentes após restauração")
                def data_fingerprint(container):
                    socket = ["-h", "/tmp"] if container == restore else []
                    raw = run(["docker", "exec", container, "pg_dump", *socket,
                               "-U", "postgres", "--data-only", "postgres"])
                    raw = re.sub(rb"(?m)^\\(?:un)?restrict .*\r?\n", b"", raw)
                    return hashlib.sha256(raw).hexdigest()
                if data_fingerprint(db) != data_fingerprint(restore):
                    raise RuntimeError("Dados divergentes após restauração")
                if sql(restore, "select count(*) from auth.users;") != sql(db, "select count(*) from auth.users;"):
                    raise RuntimeError("Dados Auth divergentes")
                if sql(restore, "select count(*) from public.experience_sessions where day='2099-01-01';") != "1":
                    raise RuntimeError("Dados de aplicação divergentes")
            finally:
                subprocess.run(["docker", "rm", "-f", restore], capture_output=True)
            print("H5: 32 migrations, 8 regressões SQL, Auth/API, cron e restauração do banco aprovados.")
        finally:
            subprocess.run(["docker", "rm", "-f", restore], capture_output=True)
            subprocess.run(["supabase", "stop", "--no-backup"], cwd=scratch, capture_output=True)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        # Não imprimir saídas do CLI, dumps, chaves ou respostas de autenticação.
        raise SystemExit("H5: falha na etapa " + STAGE + "; homologação pendente.")
