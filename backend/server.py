"""
Minetrack - Backend API Server (SQLite version)
FastAPI + aiosqlite (no MongoDB required)
"""
import asyncio
import hashlib
import re
import json
import logging
import os
import secrets
import uuid
import aiosqlite
from datetime import datetime, timedelta, timezone
from pathlib import Path
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import BackgroundTasks, FastAPI, HTTPException, Query, Request, Response, Depends
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from dotenv import load_dotenv
from pydantic import BaseModel, Field, ValidationError

from models import (
    UserCreate, UserLogin, ProfilePhotoUpdate,
    PegCreate, PegUpdate,
    WorkProgressCreate, DrillingCreate, BlastingCreate,
    ProductionCreate, EquipmentCreate, LaborCreate,
    HSECreate, GeologyCreate, SupportCreate, FinancialCreate,
    PegAdvanceCreate, IncidentCreate, HSEChecklistCreate,
    EquipmentPanneCreate, MiniReportCreate,
    PtoCreate, FaceExaminationCreate, GroundSupportCreate
)
import database
import google_oauth
import apple_push
import apple_signin
import jwt
from assistant import AssistantRequest, decide as decide_assistant_task, local_decision
from routers import operations
from auth_utils import (
    hash_password, verify_password,
    create_access_token, get_current_user, record_id, require_role
)

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")
logger = logging.getLogger(__name__)

# Chemin de la base : backend/minetrack.db en local ; sur un hebergeur sans
# disque inscriptible (Vercel), MINETRACK_DB_PATH=/tmp/minetrack.db.
DB_PATH = database.DB_PATH  # utilise seulement en mode SQLite

# ─── Tables DDL ──────────────────────────────────────────────────────────────
TABLES = {
    "auth_throttle": """
        CREATE TABLE IF NOT EXISTS auth_throttle (
            bucket TEXT PRIMARY KEY,
            expires_at BIGINT NOT NULL,
            attempts INTEGER NOT NULL
        )
    """,
    "users": """
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            email TEXT NOT NULL,
            password TEXT NOT NULL,
            name TEXT,
            role TEXT DEFAULT 'operator',
            created_at TEXT,
            status TEXT DEFAULT 'active',
            profile_photo TEXT
        )
    """,
    "google_native_grants": """
        CREATE TABLE IF NOT EXISTS google_native_grants (
            grant_hash TEXT PRIMARY KEY,
            challenge TEXT NOT NULL,
            user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            expires_at BIGINT NOT NULL
        )
    """,
    "apple_identities": """
        CREATE TABLE IF NOT EXISTS apple_identities (
            apple_subject TEXT PRIMARY KEY,
            user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE
        )
    """,
    "ios_push_devices": """
        CREATE TABLE IF NOT EXISTS ios_push_devices (
            token TEXT PRIMARY KEY,
            user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE
        )
    """,
    "pegs": """
        CREATE TABLE IF NOT EXISTS pegs (
            id TEXT PRIMARY KEY,
            peg_id TEXT,
            zone TEXT,
            coordinates TEXT,
            status TEXT DEFAULT 'active',
            date_installed TEXT,
            notes TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
    "work_progress": """
        CREATE TABLE IF NOT EXISTS work_progress (
            id TEXT PRIMARY KEY,
            peg_id TEXT,
            activity TEXT,
            team TEXT,
            progress_percent REAL DEFAULT 0,
            status TEXT DEFAULT 'in_progress',
            start_date TEXT,
            end_date TEXT,
            notes TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
    "drilling": """
        CREATE TABLE IF NOT EXISTS drilling (
            id TEXT PRIMARY KEY,
            peg_id TEXT,
            hole_id TEXT,
            depth_m REAL,
            diameter_mm REAL,
            rock_type TEXT,
            status TEXT DEFAULT 'planned',
            date TEXT,
            operator TEXT,
            notes TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
    "blasting": """
        CREATE TABLE IF NOT EXISTS blasting (
            id TEXT PRIMARY KEY,
            peg_id TEXT,
            blast_id TEXT,
            explosives_kg REAL,
            holes_count INTEGER,
            date TEXT,
            status TEXT DEFAULT 'planned',
            result TEXT,
            advance_after_blast_m REAL,
            reentry_minutes INTEGER,
            notes TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
    "production": """
        CREATE TABLE IF NOT EXISTS production (
            id TEXT PRIMARY KEY,
            peg_id TEXT,
            date TEXT,
            material_type TEXT,
            volume_m3 REAL,
            tonnage REAL,
            equipment_id TEXT,
            shift TEXT DEFAULT 'day',
            notes TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
    "equipment": """
        CREATE TABLE IF NOT EXISTS equipment (
            id TEXT PRIMARY KEY,
            equipment_id TEXT,
            name TEXT,
            type TEXT,
            status TEXT DEFAULT 'operational',
            hours_used REAL DEFAULT 0,
            next_service_date TEXT,
            location TEXT,
            notes TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
    "labor": """
        CREATE TABLE IF NOT EXISTS labor (
            id TEXT PRIMARY KEY,
            employee_id TEXT,
            name TEXT,
            role TEXT,
            team TEXT,
            shift TEXT DEFAULT 'day',
            hours_worked REAL DEFAULT 0,
            date TEXT,
            peg_id TEXT,
            origin_status TEXT DEFAULT 'national',
            contract_type TEXT DEFAULT 'direct',
            notes TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
    "hse": """
        CREATE TABLE IF NOT EXISTS hse (
            id TEXT PRIMARY KEY,
            incident_id TEXT,
            type TEXT,
            severity TEXT DEFAULT 'low',
            description TEXT,
            location TEXT,
            date TEXT,
            reported_by TEXT,
            status TEXT DEFAULT 'open',
            corrective_action TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
    "geology": """
        CREATE TABLE IF NOT EXISTS geology (
            id TEXT PRIMARY KEY,
            sample_id TEXT,
            peg_id TEXT,
            depth_from REAL,
            depth_to REAL,
            rock_type TEXT,
            grade_au_gt REAL,
            grade_cu_pct REAL,
            grade_co_pct REAL,
            grade_coltan_gt REAL,
            date TEXT,
            geologist TEXT,
            notes TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
    "support": """
        CREATE TABLE IF NOT EXISTS support (
            id TEXT PRIMARY KEY,
            ticket_id TEXT,
            category TEXT,
            priority TEXT DEFAULT 'medium',
            description TEXT,
            requested_by TEXT,
            assigned_to TEXT,
            status TEXT DEFAULT 'open',
            date_created TEXT,
            date_resolved TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
    "pto": """
        CREATE TABLE IF NOT EXISTS pto (
            id TEXT PRIMARY KEY,
            employee_id TEXT,
            employee_name TEXT,
            date TEXT,
            leave_type TEXT DEFAULT 'conge',
            days REAL DEFAULT 1,
            status TEXT DEFAULT 'pending',
            notes TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
    "face_examinations": """
        CREATE TABLE IF NOT EXISTS face_examinations (
            id TEXT PRIMARY KEY,
            peg_id TEXT,
            date TEXT,
            examiner TEXT,
            ground_condition TEXT DEFAULT 'safe',
            hazards_observed TEXT,
            ventilation_ok INTEGER DEFAULT 1,
            gas_readings TEXT,
            action_required TEXT,
            status TEXT DEFAULT 'cleared',
            photo TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
    "ground_support": """
        CREATE TABLE IF NOT EXISTS ground_support (
            id TEXT PRIMARY KEY,
            peg_id TEXT,
            support_type TEXT,
            quantity REAL,
            date_installed TEXT,
            state TEXT DEFAULT 'good',
            shotcrete_m3 REAL,
            concrete_m3 REAL,
            notes TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
    "financial": """
        CREATE TABLE IF NOT EXISTS financial (
            id TEXT PRIMARY KEY,
            record_id TEXT,
            date TEXT,
            category TEXT,
            currency TEXT DEFAULT 'USD',
            description TEXT,
            amount REAL,
            amount_usd REAL,
            peg_id TEXT,
            approved_by TEXT,
            notes TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
    "peg_advances": """
        CREATE TABLE IF NOT EXISTS peg_advances (
            id TEXT PRIMARY KEY,
            peg_id TEXT,
            shift TEXT,
            date TEXT,
            drilled_meters REAL DEFAULT 0,
            blasted_holes INTEGER DEFAULT 0,
            mucked_tonnage REAL DEFAULT 0,
            notes TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
    "incidents": """
        CREATE TABLE IF NOT EXISTS incidents (
            id TEXT PRIMARY KEY,
            title TEXT,
            description TEXT,
            severity TEXT DEFAULT 'low',
            location TEXT,
            date TEXT,
            reported_by TEXT,
            status TEXT DEFAULT 'open',
            created_at TEXT,
            created_by TEXT
        )
    """,
    "hse_checklists": """
        CREATE TABLE IF NOT EXISTS hse_checklists (
            id TEXT PRIMARY KEY,
            peg_id TEXT,
            shift TEXT,
            date TEXT,
            face_safe INTEGER DEFAULT 0,
            ventilation_ok INTEGER DEFAULT 0,
            gas_checked INTEGER DEFAULT 0,
            water_sprayed INTEGER DEFAULT 0,
            supports_ok INTEGER DEFAULT 0,
            notes TEXT,
            created_at TEXT,
            created_by TEXT,
            shift_boss TEXT,
            pic TEXT,
            gas_ch4 REAL,
            gas_co REAL,
            gas_o2 REAL,
            reentry_minutes INTEGER,
            status TEXT DEFAULT 'pending',
            reviewed_by TEXT,
            reviewed_at TEXT
        )
    """,
    "equipment_pannes": """
        CREATE TABLE IF NOT EXISTS equipment_pannes (
            id TEXT PRIMARY KEY,
            equipment_id TEXT,
            issue_type TEXT,
            description TEXT,
            reported_date TEXT,
            reported_by TEXT,
            status TEXT DEFAULT 'open',
            photo TEXT,
            photos TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
    "mini_reports": """
        CREATE TABLE IF NOT EXISTS mini_reports (
            id TEXT PRIMARY KEY,
            shift TEXT,
            date TEXT,
            peg_id TEXT,
            weather_conditions TEXT DEFAULT 'normal',
            safety_summary TEXT,
            production_summary TEXT,
            issues_encountered TEXT,
            submitted_by TEXT,
            created_at TEXT,
            created_by TEXT
        )
    """,
}


async def get_db():
    return await database.connect()


def row_to_dict(row, cursor):
    if row is None:
        return None
    cols = [d[0] for d in cursor.description]
    d = dict(zip(cols, row))
    # Rename 'id' -> '_id' for frontend compatibility
    if 'id' in d:
        d['_id'] = d.pop('id')
    # Parse JSON fields
    if 'coordinates' in d and d['coordinates']:
        try:
            d['coordinates'] = json.loads(d['coordinates'])
        except Exception:
            pass
    if 'photos' in d:
        d['photos'] = json.loads(d['photos']) if d['photos'] else []
    return d


def rows_to_list(rows, cursor):
    cols = [d[0] for d in cursor.description]
    result = []
    for row in rows:
        d = dict(zip(cols, row))
        if 'id' in d:
            d['_id'] = d.pop('id')
        if 'coordinates' in d and d['coordinates']:
            try:
                d['coordinates'] = json.loads(d['coordinates'])
            except Exception:
                pass
        result.append(d)
    return result


# ─── Initialisation de la base ────────────────────────────────────────────────
_db_ready = False
_unique_user_emails = False


async def _add_columns(columns):
    """Ajoute des colonnes manquantes (idempotent, SQLite et Postgres)."""
    for table, col, ddl in columns:
        try:
            async with database.connect() as db:
                if database.IS_POSTGRES:
                    await db.execute(f'ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {col} {ddl}')
                else:
                    await db.execute(f'ALTER TABLE {table} ADD COLUMN {col} {ddl}')
                await db.commit()
        except Exception:
            pass  # SQLite : colonne deja presente


async def ensure_db():
    """Cree les tables (idempotent), une fois par processus.

    Appelee au demarrage ET au premier appel d'API : sur Vercel, le lifespan
    n'est pas garanti et /tmp repart vide a chaque nouvelle instance.
    Avec MINETRACK_DEMO_ACCOUNTS=1, les comptes de demo sont aussi crees.
    """
    global _db_ready, _unique_user_emails
    if _db_ready:
        return
    if not database.IS_POSTGRES:
        DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    async with database.connect() as db:
        for sql in TABLES.values():
            await db.execute(sql)
        await database.protect_tables(db, TABLES.keys())
        await db.commit()
    # Migrations : colonnes ajoutees apres coup (bases deja creees).
    await _add_columns([
        ("users", "profile_photo", "TEXT"),
        ("equipment_pannes", "photos", "TEXT"),
        ("users", "status", "TEXT DEFAULT 'active'"),
        ("hse_checklists", "shift_boss", "TEXT"),
        ("hse_checklists", "pic", "TEXT"),
        ("hse_checklists", "gas_ch4", "REAL"),
        ("hse_checklists", "gas_co", "REAL"),
        ("hse_checklists", "gas_o2", "REAL"),
        ("hse_checklists", "reentry_minutes", "INTEGER"),
        ("hse_checklists", "status", "TEXT DEFAULT 'pending'"),
        ("hse_checklists", "reviewed_by", "TEXT"),
        ("hse_checklists", "reviewed_at", "TEXT"),
        ("incidents", "status", "TEXT DEFAULT 'open'"),
    ])
    async with database.connect() as db:
        try:
            await db.execute("CREATE UNIQUE INDEX IF NOT EXISTS ux_users_email_normalized ON users (LOWER(TRIM(email)))")
            await db.commit()
            _unique_user_emails = True
        except database.INTEGRITY_ERRORS:
            logger.error("Existing duplicate account emails prevent account creation until reconciled")
    await operations.init_operations_tables()
    if _unique_user_emails and os.environ.get("MINETRACK_DEMO_ACCOUNTS") == "1":
        from create_accounts import ensure_accounts
        ensure_accounts(DB_PATH, verbose=False)
    _db_ready = True


@asynccontextmanager
async def lifespan(app: FastAPI):
    await ensure_db()
    yield


# En production (Vercel), la documentation interactive de l'API n'est pas publiee :
# elle listait publiquement toutes les routes. En local : /docs reste disponible.
_IS_PROD = bool(os.environ.get("VERCEL")) or os.environ.get("MINETRACK_ENV") == "production"
app = FastAPI(
    title="Minetrack API", version="2.0.0", lifespan=lifespan,
    docs_url=None if _IS_PROD else "/docs",
    redoc_url=None if _IS_PROD else "/redoc",
    openapi_url=None if _IS_PROD else "/openapi.json",
)

MAX_BODY_BYTES = 10 * 1024 * 1024  # 10 Mo (photos en base64 comprises)

class BodyLimitMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] not in {"POST", "PUT", "PATCH", "DELETE"}:
            await self.app(scope, receive, send)
            return

        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            chunk = message.get("body", b"")
            if len(body) + len(chunk) > MAX_BODY_BYTES:
                response = JSONResponse({"detail": "Requête trop volumineuse (10 Mo maximum)"}, status_code=413)
                await response(scope, receive, send)
                return
            body.extend(chunk)
            if not message.get("more_body"):
                break

        async def read_body():
            nonlocal body
            if body is None:
                return await receive()
            data, body = bytes(body), None
            return {"type": "http.request", "body": data, "more_body": False}

        await self.app(scope, read_body, send)


@app.middleware("http")
async def _init_db_middleware(request: Request, call_next):
    await ensure_db()
    return await call_next(request)

app.add_middleware(BodyLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:4000", "http://127.0.0.1:4000",  # port réel du frontend (vite.config.js)
        "http://localhost:3000", "http://127.0.0.1:3000",
        "http://localhost:5173", "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(operations.router)


@app.exception_handler(RequestValidationError)
async def _validation_error(_request: Request, error: RequestValidationError):
    # Les écrans affichent « detail » tel quel : une liste d'objets ferait planter React.
    fields = ", ".join(sorted({str(e["loc"][-1]) for e in error.errors()}))
    return JSONResponse({"detail": f"Valeur invalide ou manquante : {fields}"}, status_code=422)


# ─── Auth ─────────────────────────────────────────────────────────────────────
# Inscription publique : le compte est cree EN ATTENTE (status='pending') avec
# le role demande. Il ne peut pas se connecter tant qu'un admin ou un
# superviseur ne l'a pas valide (page Utilisateurs). Le role admin ne peut
# pas etre demande. (Avant l'audit : inscription « supervisor » immediate.)
SELF_REGISTER_ROLES = {"operator", "geologist", "logistique", "support", "supervisor", "management"}
REGISTER_MAX_PER_HOUR = 5
LOGIN_MAX_FAILURES = 10
LOGIN_WINDOW_SECONDS = 15 * 60


def _client_ip(request: Request) -> str:
    if os.environ.get("VERCEL"):
        forwarded = request.headers.get("x-vercel-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


# Hash factice : /login fait toujours un calcul bcrypt, que l'email existe ou non
# (sinon le temps de reponse revele quels emails ont un compte).
_DUMMY_HASH = hash_password("minetrack-timing-equalizer")


def _is_https(request: Request) -> bool:
    return _IS_PROD or request.url.scheme == "https"


def _set_session_cookie(response: Response, request: Request, token: str):
    # secure=True en HTTPS (Vercel) : le cookie ne part jamais en clair.
    response.set_cookie("access_token", token, httponly=True, samesite="lax",
                        secure=_is_https(request), max_age=86400)


async def _consume_auth_quota(bucket: str, limit: int, window: int) -> bool:
    now = int(datetime.now(timezone.utc).timestamp())
    async with database.connect() as db:
        async with db.execute(
            """INSERT INTO auth_throttle (bucket, expires_at, attempts) VALUES (?, ?, 1)
               ON CONFLICT (bucket) DO UPDATE SET
                   attempts=CASE WHEN auth_throttle.expires_at <= ? THEN 1 ELSE auth_throttle.attempts + 1 END,
                   expires_at=CASE WHEN auth_throttle.expires_at <= ? THEN excluded.expires_at ELSE auth_throttle.expires_at END
               WHERE auth_throttle.expires_at <= ? OR auth_throttle.attempts < ?
               RETURNING attempts""",
            (bucket, now + window, now, now, now, limit),
        ) as cur:
            admitted = await cur.fetchone() is not None
        if now % 60 == 0:
            await db.execute("DELETE FROM auth_throttle WHERE expires_at <= ?", (now,))
        await db.commit()
    return admitted


@app.post("/api/auth/register")
async def register(user_input: UserCreate, request: Request):
    """Demande de compte : creee en attente, sans session, a valider par l'equipe."""
    ip = _client_ip(request)
    if not await _consume_auth_quota(f"register:{ip}", REGISTER_MAX_PER_HOUR, 3600):
        raise HTTPException(status_code=429, detail="Trop de demandes : réessayez dans une heure")

    email = (user_input.email or "").lower().strip()
    name = (user_input.name or "").strip()
    if len(email) > 254 or "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=422, detail="Email invalide")
    if not name:
        raise HTTPException(status_code=422, detail="Nom requis")
    if len(user_input.password or "") < 8:
        raise HTTPException(status_code=422, detail="Mot de passe : 8 caractères minimum")
    if len(user_input.password.encode()) > 72:
        raise HTTPException(status_code=422, detail="Mot de passe : 72 octets maximum")
    if user_input.role not in SELF_REGISTER_ROLES:
        raise HTTPException(status_code=422, detail="Rôle non disponible à l'inscription")
    await _insert_user(str(uuid.uuid4()), email, user_input.password, name, user_input.role,
                       datetime.now(timezone.utc).isoformat(), "pending")
    return {"message": "Demande envoyée : un administrateur ou un superviseur doit valider votre compte.",
            "status": "pending"}


@app.post("/api/auth/login")
async def login(user_input: UserLogin, request: Request, response: Response):
    email = user_input.email.lower().strip()
    if len(email) > 254:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    client_ip = _client_ip(request)
    ip_bucket = f"login-ip:{client_ip}"
    account_bucket = f"login-source-account:{client_ip}:{email}"
    if not await _consume_auth_quota(ip_bucket, 60, LOGIN_WINDOW_SECONDS) or not await _consume_auth_quota(
        account_bucket, LOGIN_MAX_FAILURES, LOGIN_WINDOW_SECONDS
    ):
        raise HTTPException(status_code=429, detail="Trop de tentatives : réessayez dans 15 minutes")
    async with database.connect() as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM users WHERE email=?", (email,)) as cur:
            users = await cur.fetchall()
    
    valid_user = None
    for u in users:
        # bcrypt est lent exprès : hors de la boucle, sinon chaque connexion fige tout le serveur.
        if await asyncio.to_thread(verify_password, user_input.password, u["password"]):
            valid_user = u
            break
    if not users:
        await asyncio.to_thread(verify_password, user_input.password, _DUMMY_HASH)

    if not valid_user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    async with database.connect() as db:
        await db.execute("DELETE FROM auth_throttle WHERE bucket=?", (account_bucket,))
        # Toute la mine partage une adresse IP : seuls les échecs comptent, sinon la relève se bloque.
        await db.execute("UPDATE auth_throttle SET attempts=attempts-1 WHERE bucket=?", (ip_bucket,))
        await db.commit()
    if (valid_user["status"] or "active") != "active":
        raise HTTPException(status_code=403, detail="Compte en attente de validation par un administrateur ou un superviseur")

    token = create_access_token({"sub": valid_user["id"], "email": email, "role": valid_user["role"], "name": valid_user["name"]})
    _set_session_cookie(response, request, token)
    return {"message": "Login successful", "sub": valid_user["id"], "email": email,
            "role": valid_user["role"], "name": valid_user["name"], "profile_photo": valid_user["profile_photo"]}


@app.post("/api/auth/logout")
async def logout(request: Request, response: Response):
    response.delete_cookie("access_token", httponly=True, samesite="lax", secure=_is_https(request))
    return {"message": "Logged out"}


@app.delete("/api/auth/me")
async def delete_own_account(request: Request, response: Response, current_user: dict = Depends(get_current_user)):
    """Suppression du compte par son titulaire (exigence App Store 5.1.1(v)).
    Les saisies de terrain restent dans les registres de la mine (avec l'e-mail ou le nom
    de l'auteur tels qu'enregistres) : elles appartiennent a l'exploitation, pas au compte."""
    user_id = current_user["sub"]
    async with database.connect() as db:
        if current_user.get("role") == "admin":
            async with db.execute(
                "SELECT COUNT(*) FROM users WHERE role='admin' AND COALESCE(status,'active')='active' AND id<>?",
                (user_id,),
            ) as cur:
                other_admins = (await cur.fetchone())[0]
            if not other_admins:
                raise HTTPException(status_code=409, detail="Dernier administrateur : désignez un autre administrateur avant de supprimer ce compte")
        for linked in ("apple_identities", "ios_push_devices", "google_native_grants"):
            await db.execute(f"DELETE FROM {linked} WHERE user_id=?", (user_id,))
        await db.execute("DELETE FROM users WHERE id=?", (user_id,))
        await db.commit()
    response.delete_cookie("access_token", httponly=True, samesite="lax", secure=_is_https(request))
    return {"message": "Compte supprimé"}


@app.get("/api/auth/me")
async def get_me(current_user: dict = Depends(get_current_user)):
    async with database.connect() as db:
        async with db.execute("SELECT profile_photo FROM users WHERE id=?", (current_user["sub"],)) as cursor:
            row = await cursor.fetchone()
    return {**current_user, "profile_photo": row[0] if row else None}


@app.get("/api/auth/oauth/providers")
async def oauth_providers():
    return {"google": google_oauth.configured()}


@app.get("/api/auth/oauth/google")
async def start_google_oauth(native_challenge: str = ""):
    if native_challenge and not re.fullmatch(r"[a-f0-9]{64}", native_challenge):
        raise HTTPException(400, "Invalid mobile challenge")
    if not google_oauth.configured():
        return RedirectResponse(
            "minetrack-auth://google?error=failed" if native_challenge else "/login?oauth_error=unavailable",
            status_code=303,
        )
    url, state_cookie = google_oauth.authorization()
    if native_challenge:
        state_cookie += f".{native_challenge}"
    response = RedirectResponse(url, status_code=303, headers={"Cache-Control": "no-store"})
    response.set_cookie("mt_google_state", state_cookie, max_age=600, path="/api/auth/oauth/google/callback",
                        secure=True, httponly=True, samesite="lax")
    return response


@app.get("/api/auth/oauth/google/callback")
async def finish_google_oauth(request: Request, state: str = "", code: str = ""):
    state_cookie = request.cookies.get("mt_google_state", "")
    expected, _, extra = state_cookie.partition(".")
    verifier, _, challenge = extra.partition(".")
    native = bool(re.fullmatch(r"[a-f0-9]{64}", challenge))
    destination = "/login?oauth_error=failed"
    user = None
    if code and verifier and state.isascii() and secrets.compare_digest(state, expected) and google_oauth.configured():
        try:
            email = await asyncio.to_thread(google_oauth.verified_email, code, verifier)
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            email = None
        if email:
            async with database.connect() as db:
                async with db.execute(
                    "SELECT id, email, role, name FROM users WHERE LOWER(TRIM(email))=? AND COALESCE(status, 'active')='active'",
                    (email,),
                ) as cursor:
                    matches = await cursor.fetchall()
            if len(matches) == 1:
                user = matches[0]
                destination = "/"
            else:
                destination = "/login?oauth_error=account"

    if native:
        if user:
            grant = secrets.token_urlsafe(32)
            now = int(datetime.now(timezone.utc).timestamp())
            async with database.connect() as db:
                await db.execute("DELETE FROM google_native_grants WHERE expires_at<=?", (now,))
                await db.execute("INSERT INTO google_native_grants VALUES(?,?,?,?)",
                                 (hashlib.sha256(grant.encode()).hexdigest(), challenge, user[0], now + 90))
                await db.commit()
            destination = f"minetrack-auth://google?grant={grant}"
        else:
            error = "account" if destination.endswith("=account") else "failed"
            destination = f"minetrack-auth://google?error={error}"
    response = RedirectResponse(destination, status_code=303, headers={"Cache-Control": "no-store"})
    response.delete_cookie("mt_google_state", path="/api/auth/oauth/google/callback", secure=True, httponly=True)
    if user and not native:
        token = create_access_token(dict(zip(("sub", "email", "role", "name"), user)))
        _set_session_cookie(response, request, token)
    return response


class GoogleNativeGrant(BaseModel):
    grant: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")
    verifier: str = Field(pattern=r"^[a-f0-9]{64}$")


@app.post("/api/auth/oauth/google/native")
async def finish_google_native(body: GoogleNativeGrant, request: Request, response: Response):
    grant_hash = hashlib.sha256(body.grant.encode()).hexdigest()
    challenge = hashlib.sha256(body.verifier.encode()).hexdigest()
    now = int(datetime.now(timezone.utc).timestamp())
    async with database.connect() as db:
        async with db.execute(
            "DELETE FROM google_native_grants WHERE grant_hash=? AND challenge=? AND expires_at>? RETURNING user_id",
            (grant_hash, challenge, now),
        ) as cursor:
            grant = await cursor.fetchone()
        user = None
        if grant:
            async with db.execute(
                "SELECT id,email,role,name FROM users WHERE id=? AND COALESCE(status,'active')='active'",
                (grant[0],),
            ) as cursor:
                user = await cursor.fetchone()
        await db.commit()
    if not user:
        raise HTTPException(401, "Connexion Google expirée ou invalide")
    _set_session_cookie(response, request, create_access_token(dict(zip(("sub", "email", "role", "name"), user))))
    response.headers["Cache-Control"] = "no-store"
    return {"authenticated": True}


@app.put("/api/auth/profile-photo")
async def update_profile_photo(body: ProfilePhotoUpdate, current_user: dict = Depends(get_current_user)):
    async with database.connect() as db:
        await db.execute("UPDATE users SET profile_photo=? WHERE id=?", (body.photo, current_user["sub"]))
        await db.commit()
    return {"profile_photo": body.photo}


class PushDevice(BaseModel):
    token: str = Field(min_length=32, max_length=256, pattern=r"^[a-f0-9]+$")


class AppleIdentityToken(BaseModel):
    token: str = Field(min_length=32, max_length=8192)


def apple_nonce(response: Response, scope: str, account: str = ""):
    nonce = secrets.token_urlsafe(32)
    response.set_cookie(apple_signin.COOKIE, f"{nonce}.{account}", max_age=300, path=f"/api/auth/apple/{scope}",
                        secure=True, httponly=True, samesite="strict")
    response.headers["Cache-Control"] = "no-store"
    return {"nonce": nonce}


@app.get("/api/auth/apple/login/challenge")
async def apple_login_challenge(response: Response):
    return apple_nonce(response, "login")


@app.get("/api/auth/apple/link/challenge")
async def apple_link_challenge(response: Response, current_user: dict = Depends(get_current_user)):
    return apple_nonce(response, "link", current_user["sub"])


async def apple_subject(request: Request, body: AppleIdentityToken, account: str = ""):
    nonce, separator, bound_account = request.cookies.get(apple_signin.COOKIE, "").partition(".")
    if not separator or not nonce or not nonce.isascii() or bound_account != account:
        raise HTTPException(400, "Demande Apple expirée")
    if not await _consume_auth_quota(f"apple-auth:{_client_ip(request)}", 45, 900):
        raise HTTPException(429, "Trop de tentatives Apple")
    try:
        return await asyncio.to_thread(apple_signin.verified_subject, body.token, nonce)
    except (jwt.PyJWTError, OSError, ValueError, TypeError):
        raise HTTPException(401, "Impossible de vérifier le compte Apple") from None


@app.post("/api/auth/apple/link")
async def link_apple(body: AppleIdentityToken, request: Request, response: Response,
                     current_user: dict = Depends(get_current_user)):
    account = current_user["sub"]
    subject = await apple_subject(request, body, account)
    async with database.connect() as db:
        await db.execute("INSERT INTO apple_identities(apple_subject,user_id) VALUES(?,?) ON CONFLICT DO NOTHING",
                         (subject, account))
        async with db.execute("SELECT user_id FROM apple_identities WHERE apple_subject=?", (subject,)) as cursor:
            linked = await cursor.fetchone()
        if linked is None or linked[0] != account:
            raise HTTPException(409, "Un compte Apple est déjà associé")
        await db.commit()
    response.delete_cookie(apple_signin.COOKIE, path="/api/auth/apple/link")
    return {"linked": True}


@app.post("/api/auth/apple/login")
async def login_apple(body: AppleIdentityToken, request: Request, response: Response):
    subject = await apple_subject(request, body)
    async with database.connect() as db:
        async with db.execute(
            "SELECT u.id,u.email,u.role,u.name FROM apple_identities i JOIN users u ON u.id=i.user_id "
            "WHERE i.apple_subject=? AND COALESCE(u.status,'active')='active'", (subject,),
        ) as cursor:
            user = await cursor.fetchone()
    if not user:
        raise HTTPException(403, "Associe d’abord ton compte Apple depuis le menu MineTrack.")
    _set_session_cookie(response, request, create_access_token(dict(zip(("sub", "email", "role", "name"), user))))
    response.delete_cookie(apple_signin.COOKIE, path="/api/auth/apple/login")
    return {"authenticated": True}


@app.get("/api/auth/push/status")
async def ios_push_status(current_user: dict = Depends(get_current_user)):
    return {"available": apple_push.configured() and current_user["role"] in {"admin", "supervisor"}}


@app.put("/api/auth/push/device")
async def save_ios_push_device(body: PushDevice, current_user: dict = Depends(get_current_user)):
    if not apple_push.configured():
        raise HTTPException(status_code=503, detail="Notifications iPhone indisponibles")
    if current_user["role"] not in {"admin", "supervisor"}:
        raise HTTPException(status_code=403, detail="Notifications indisponibles pour ce rôle")
    async with database.connect() as db:
        await db.execute(
            "INSERT INTO ios_push_devices(token, user_id) VALUES (?, ?) "
            "ON CONFLICT(token) DO UPDATE SET user_id=excluded.user_id",
            (body.token, current_user["sub"]),
        )
        await db.commit()
    return {"enabled": True}


@app.delete("/api/auth/push/device")
async def remove_ios_push_device(body: PushDevice, current_user: dict = Depends(get_current_user)):
    async with database.connect() as db:
        await db.execute("DELETE FROM ios_push_devices WHERE token=? AND user_id=?", (body.token, current_user["sub"]))
        await db.commit()
    return {"enabled": False}


@app.post("/api/assistant")
async def run_assistant(body: AssistantRequest, request: Request, current_user: dict = Depends(get_current_user)):
    can_view_users = current_user["role"] in {"admin", "supervisor"}
    action = body.action
    if action is None:
        message = body.message.strip()
        if not message:
            raise HTTPException(status_code=422, detail="Saisissez une demande.")
        decision = local_decision(message)
        if decision is None:
            user_bucket = f"assistant-user:{current_user['sub']}"
            if not await _consume_auth_quota(user_bucket, 12, 3600) or not await _consume_auth_quota(
                "assistant-project", 150, 3600
            ):
                raise HTTPException(status_code=429, detail="Limite de demandes IA atteinte. Réessayez plus tard.")
            oidc_token = request.headers.get("x-vercel-oidc-token") if os.getenv("VERCEL") == "1" else None
            try:
                decision = await asyncio.to_thread(decide_assistant_task, message, can_view_users, oidc_token)
            except (OSError, RuntimeError, ValueError, KeyError, IndexError, TypeError) as error:
                logger.warning("Assistant gateway unavailable (%s, HTTP %s)", type(error).__name__, getattr(error, "code", None))
                raise HTTPException(status_code=503, detail="L’IA est momentanément indisponible. Les raccourcis restent utilisables.") from None
        if decision.action == "reply":
            return {"reply": decision.reply.strip() or "Pouvez-vous préciser la tâche ?"}
        action = decision.action

    if action == "count_pending_users" and not can_view_users:
        raise HTTPException(status_code=403, detail="Votre rôle ne donne pas accès aux demandes de compte.")
    async with database.connect() as db:
        if action == "count_pending_users":
            async with db.execute("SELECT COUNT(*) FROM users WHERE status='pending'") as cursor:
                count = (await cursor.fetchone())[0]
            return {"reply": f"Demandes de compte en attente de validation : {count}."}
        async with db.execute("SELECT COUNT(*) FROM pegs") as cursor:
            count = (await cursor.fetchone())[0]
        return {"reply": f"PEG enregistrés dans MineTrack : {count}."}


@app.get("/api/supervisor/users")
async def list_users(current_user: dict = Depends(require_role("supervisor", "admin"))):
    async with database.connect() as db:
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT id, email, name, role, created_at, status FROM users ORDER BY created_at DESC") as cur:
            rows = await cur.fetchall()
            return [{"id": r["id"], "email": r["email"], "name": r["name"], "role": r["role"],
                     "created_at": r["created_at"], "status": r["status"] or "active"} for r in rows]


ALL_ROLES = {"admin", "management", "supervisor", "logistique", "support", "geologist", "operator"}
# Ce qu'un superviseur a le droit de creer (jamais admin / management / superviseur).
SUPERVISOR_CREATABLE = {"operator", "geologist", "logistique", "support"}


class StaffCreate(BaseModel):
    email: str
    name: str
    role: str
    password: str


async def _insert_user(uid, email, password, name, role, created, status):
    if not _unique_user_emails:
        raise HTTPException(status_code=503, detail="La création de comptes est temporairement indisponible")
    try:
        async with database.connect() as db:
            await db.execute(
                "INSERT INTO users (id, email, password, name, role, created_at, status) VALUES (?,?,?,?,?,?,?)",
                (uid, email, hash_password(password), name, role, created, status),
            )
            await db.commit()
    except database.INTEGRITY_ERRORS as error:
        raise HTTPException(status_code=409, detail="Un compte existe déjà avec cet email") from error


@app.post("/api/supervisor/users")
async def create_user(body: StaffCreate, current_user: dict = Depends(require_role("supervisor", "admin"))):
    email = body.email.lower().strip()
    if len(email) > 254 or "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=422, detail="Email invalide")
    if not body.name.strip():
        raise HTTPException(status_code=422, detail="Nom requis")
    if len(body.password) < 8:
        raise HTTPException(status_code=422, detail="Mot de passe : 8 caractères minimum")
    if len(body.password.encode()) > 72:
        raise HTTPException(status_code=422, detail="Mot de passe : 72 octets maximum")
    if body.role not in ALL_ROLES:
        raise HTTPException(status_code=422, detail="Rôle inconnu")
    if current_user.get("role") != "admin" and body.role not in SUPERVISOR_CREATABLE:
        raise HTTPException(status_code=403, detail="Un superviseur ne peut pas créer ce rôle")
    uid = str(uuid.uuid4())
    created = datetime.now(timezone.utc).isoformat()
    await _insert_user(uid, email, body.password, body.name.strip(), body.role, created, "active")
    return {"id": uid, "email": email, "name": body.name.strip(), "role": body.role, "created_at": created}


@app.post("/api/supervisor/users/{user_id}/approve")
async def approve_user(user_id: str, current_user: dict = Depends(require_role("supervisor", "admin"))):
    """Valide une demande de compte (status pending -> active)."""
    async with database.connect() as db:
        async with db.execute("SELECT role, status FROM users WHERE id=?", (user_id,)) as cur:
            target = await cur.fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="Utilisateur introuvable")
        if current_user.get("role") != "admin" and target[0] not in SUPERVISOR_CREATABLE:
            raise HTTPException(status_code=403, detail="Seul un administrateur peut valider ce rôle")
        await db.execute("UPDATE users SET status='active' WHERE id=?", (user_id,))
        await db.commit()
    return {"message": "Compte validé"}


@app.delete("/api/supervisor/users/{user_id}")
async def delete_user(user_id: str, current_user: dict = Depends(require_role("supervisor", "admin"))):
    if user_id == current_user.get("sub"):
        raise HTTPException(status_code=400, detail="Impossible de supprimer son propre compte")
    async with database.connect() as db:
        async with db.execute("SELECT role FROM users WHERE id=?", (user_id,)) as cur:
            target = await cur.fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="Utilisateur introuvable")
        if current_user.get("role") != "admin" and target[0] not in SUPERVISOR_CREATABLE:
            raise HTTPException(status_code=403, detail="Seul un administrateur peut supprimer ce rôle")
        # SQLite n'applique pas ON DELETE CASCADE sans PRAGMA foreign_keys : on nettoie
        # explicitement, sinon l'identifiant Apple reste lie a un compte supprime et
        # ne peut plus etre associe a un autre compte.
        for linked in ("apple_identities", "ios_push_devices", "google_native_grants"):
            await db.execute(f"DELETE FROM {linked} WHERE user_id=?", (user_id,))
        await db.execute("DELETE FROM users WHERE id=?", (user_id,))
        await db.commit()
    return {"message": "User deleted"}


# ─── Dashboard ────────────────────────────────────────────────────────────────
# Les indicateurs globaux (dont le total des depenses) sont reserves a l'encadrement :
# avant, tout compte connecte (operateur, logistique...) pouvait lire les finances ici.
DASHBOARD_READERS = require_role("admin", "supervisor", "management")


@app.get("/api/health")
async def health():
    """Vérifie la disponibilité de la base sans divulguer les erreurs internes."""
    try:
        async with database.connect() as db:
            async with db.execute("SELECT 1") as cur:
                await cur.fetchone()
    except Exception as error:
        raise HTTPException(status_code=503, detail="Base de données indisponible") from error
    return {"status": "ok", "database": "postgres" if database.IS_POSTGRES else "sqlite"}


# Dépense en dollars : montant converti, sinon montant saisi s'il est déjà en dollars.
COST_USD = "COALESCE(amount_usd, CASE WHEN COALESCE(currency, 'USD') = 'USD' THEN amount END)"
# Incidents des deux sources : registre HSE et signalements envoyés du terrain.
ALL_INCIDENTS = (
    "(SELECT type, severity, status, date FROM hse "
    "UNION ALL SELECT 'field_report', severity, status, date FROM incidents) AS all_incidents"
)


@app.get("/api/dashboard/stats")
async def dashboard_stats(current_user: dict = Depends(DASHBOARD_READERS)):
    async with database.connect() as db:
        today = database.mine_today().isoformat()
        async def count(table, where="1=1"):
            async with db.execute(f"SELECT COUNT(*) FROM {table} WHERE {where}") as c:
                return (await c.fetchone())[0]

        async def scalar(sql, parameters=()):
            async with db.execute(sql, parameters) as c:
                r = await c.fetchone()
                return r[0] or 0 if r else 0

        avg_progress = await scalar("SELECT AVG(progress_percent) FROM work_progress WHERE status != 'completed'")

        async with db.execute(
            "SELECT team, AVG(progress_percent) as perf FROM work_progress WHERE team IS NOT NULL AND team != '' GROUP BY team ORDER BY perf DESC LIMIT 5"
        ) as c:
            team_performance = [{"team": r[0], "avg_progress": round(r[1] or 0, 1)} for r in await c.fetchall()]

        return {
            "pegs": {
                "total": await count("pegs"),
                "active": await count("pegs", "status='active'"),
                "completed": await count("pegs", "status='completed'"),
                "avg_progress": round(avg_progress, 1),
            },
            "safety": {
                "open_incidents": await count(ALL_INCIDENTS, "status <> 'closed'"),
                "critical": await count(ALL_INCIDENTS, "status <> 'closed' AND severity='critical'"),
            },
            "equipment": {
                "operational": await count("equipment", "status='operational'"),
                "maintenance": await count("equipment", "status='maintenance'"),
                "breakdown": await count("equipment", "status='breakdown'"),
            },
            "production": {
                "total_tonnage": round(await scalar("SELECT SUM(tonnage) FROM production"), 2),
                "today_tonnage": round(await scalar("SELECT SUM(tonnage) FROM production WHERE date=?", (today,)), 2),
            },
            "labor": {
                "total": await count("labor"),
                "national": await count("labor", "origin_status='national'"),
                "expat": await count("labor", "origin_status='expat'"),
            },
            "financial": {
                "total_cost_usd": round(await scalar(f"SELECT SUM({COST_USD}) FROM financial"), 2),
            },
            "team_performance": team_performance,
        }


@app.get("/api/dashboard/charts")
async def dashboard_charts(current_user: dict = Depends(DASHBOARD_READERS)):
    async with database.connect() as db:
        today = database.mine_today()
        async with db.execute(
            "SELECT date, SUM(tonnage) FROM production WHERE date BETWEEN ? AND ? GROUP BY date ORDER BY date DESC",
            ((today - timedelta(days=29)).isoformat(), today.isoformat()),
        ) as c:
            prod = [{"date": r[0], "tonnage": r[1]} for r in await c.fetchall()]

        async with db.execute(f"SELECT type, COUNT(*) FROM {ALL_INCIDENTS} GROUP BY type") as c:
            hse_by_type = {r[0]: r[1] for r in await c.fetchall()}

        async with db.execute("SELECT status, COUNT(*) FROM equipment GROUP BY status") as c:
            equip_status = {r[0]: r[1] for r in await c.fetchall()}

        # Dernier relevé enregistré par PEG, avec un ordre stable en cas d'égalité.
        async with db.execute(
            """
            WITH latest AS (
                SELECT peg_id, progress_percent,
                       ROW_NUMBER() OVER (
                           PARTITION BY peg_id ORDER BY created_at DESC NULLS LAST, id DESC
                       ) AS rank
                FROM work_progress
                WHERE peg_id IS NOT NULL AND peg_id <> '' AND progress_percent IS NOT NULL
            )
            SELECT peg_id, progress_percent FROM latest WHERE rank = 1 ORDER BY peg_id
            """
        ) as c:
            peg_progress = [{"peg_id": r[0], "progress": round(r[1], 1)} for r in await c.fetchall()]

        # Incidents par jour (14 derniers jours avec données)
        async with db.execute(
            f"SELECT date, COUNT(*) as n FROM {ALL_INCIDENTS} WHERE date IS NOT NULL AND date != '' GROUP BY date ORDER BY date DESC LIMIT 14"
        ) as c:
            incidents_by_day = [{"date": r[0], "count": r[1]} for r in await c.fetchall()]

        # PTO (congés) par jour
        async with db.execute(
            "SELECT date, SUM(days) as total_days FROM pto WHERE date IS NOT NULL AND date != '' GROUP BY date ORDER BY date DESC LIMIT 14"
        ) as c:
            pto_by_day = [{"date": r[0], "days": r[1] or 0} for r in await c.fetchall()]

    return {
        "production_trend": list(reversed(prod)),
        "hse_by_type": hse_by_type,
        "equipment_status": equip_status,
        "peg_progress": peg_progress,
        "incidents_by_day": list(reversed(incidents_by_day)),
        "pto_by_day": list(reversed(pto_by_day)),
    }


# Modifier / supprimer des donnees metier : admin et superviseur uniquement.
# (Avant : tout compte connecte, ex. un operateur pouvait effacer les finances.)
MANAGERS = require_role("admin", "supervisor")


@app.get("/api/pegs")
async def list_pegs(current_user: dict = Depends(get_current_user)):
    async with database.connect() as db:
        async with db.execute("SELECT * FROM pegs ORDER BY created_at DESC LIMIT 200") as cur:
            rows = await cur.fetchall()
            return rows_to_list(rows, cur)


@app.post("/api/pegs")
async def create_peg(body: PegCreate, uid: str = Depends(record_id), current_user: dict = Depends(MANAGERS)):
    now = datetime.now(timezone.utc).isoformat()
    coords = json.dumps(body.coordinates) if body.coordinates else None
    async with database.connect() as db:
        await db.execute(
            "INSERT INTO pegs VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING",
            (uid, body.peg_id, body.zone, coords, body.status,
             body.date_installed, body.notes, now, current_user.get("email"))
        )
        await db.commit()
    return {"_id": uid, **body.model_dump(), "created_at": now}


@app.get("/api/pegs/{item_id}")
async def get_peg(item_id: str, current_user: dict = Depends(get_current_user)):
    async with database.connect() as db:
        async with db.execute("SELECT * FROM pegs WHERE id=?", (item_id,)) as cur:
            row = await cur.fetchone()
            if not row:
                raise HTTPException(status_code=404)
            return row_to_dict(row, cur)


@app.put("/api/pegs/{item_id}")
async def update_peg(item_id: str, body: PegUpdate, current_user: dict = Depends(MANAGERS)):
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    if not updates:
        return {"message": "Nothing to update"}
    set_clause = ", ".join(f"{k}=?" for k in updates)
    async with database.connect() as db:
        updated = (await db.execute(f"UPDATE pegs SET {set_clause} WHERE id=?", (*updates.values(), item_id))).rowcount
        await db.commit()
    if not updated:
        raise HTTPException(status_code=404, detail="PEG introuvable")
    return {"message": "Updated"}


@app.delete("/api/pegs/{item_id}")
async def delete_peg(item_id: str, current_user: dict = Depends(MANAGERS)):
    async with database.connect() as db:
        cur = await db.execute("DELETE FROM pegs WHERE id=?", (item_id,))
        deleted = cur.rowcount
        await db.commit()
    if not deleted:
        raise HTTPException(status_code=404, detail="PEG introuvable")
    return {"message": "Deleted"}


# ─── Generic CRUD factory ─────────────────────────────────────────────────────
def make_generic_routes(route_name: str, table: str, ModelClass, fields: list):
    """Adds GET list, POST create, GET one, DELETE one for a table."""
    read_access = {
        "financial": DASHBOARD_READERS,
        "labor": MANAGERS,
        "pto": MANAGERS,
    }.get(route_name, get_current_user)
    write_access = {
        "financial": require_role("admin"),
        "labor": MANAGERS,
        "pto": MANAGERS,
    }.get(route_name, get_current_user)
    manage_access = write_access if route_name == "financial" else MANAGERS
    # Les photos (base64) ne partent pas dans les listes : elles se lisent via GET /{id}.
    list_columns = {
        "equipment_pannes": "id, equipment_id, issue_type, description, reported_date, reported_by, status, created_at, created_by",
        "face_examinations": "id, " + ", ".join(f for f in fields if f != "photo") + ", created_at, created_by",
    }.get(table, "*")

    day_column = next((c for c in ("date", "reported_date", "date_installed") if c in fields), None)

    @app.get(f"/api/{route_name}")
    async def list_items(
        date_from: Optional[str] = Query(None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
        date_to: Optional[str] = Query(None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
        current_user: dict = Depends(read_access),
    ):
        # Une période demandée est renvoyée complète ; sans période, les 200 dernières saisies.
        where, args, limit = "", (), 200
        if day_column and date_from and date_to:
            where, args, limit = f"WHERE {day_column} BETWEEN ? AND ?", (date_from, date_to), 5000
        async with database.connect() as db:
            async with db.execute(
                f"SELECT {list_columns} FROM {table} {where} ORDER BY created_at DESC LIMIT {limit}", args
            ) as cur:
                rows = await cur.fetchall()
                return rows_to_list(rows, cur)

    @app.post(f"/api/{route_name}")
    async def create_item(body: ModelClass, background_tasks: BackgroundTasks, uid: str = Depends(record_id),
                          current_user: dict = Depends(write_access)):
        now = datetime.now(timezone.utc).isoformat()
        data = body.model_dump()
        values = [uid] + [json.dumps(data[f]) if f == "photos" else data.get(f) for f in fields] + [now, current_user.get("email")]
        placeholders = ",".join("?" for _ in range(len(values)))
        cols = "id," + ",".join(fields) + ",created_at,created_by"
        async with database.connect() as db:
            created = (await db.execute(
                f"INSERT INTO {table} ({cols}) VALUES ({placeholders}) ON CONFLICT (id) DO NOTHING", values)).rowcount
            await db.commit()
        if created and route_name in apple_push.MESSAGES:
            background_tasks.add_task(apple_push.notify_managers, route_name, current_user["sub"])
        return {"id": uid, **data, "created_at": now}

    @app.get(f"/api/{route_name}/{{item_id}}")
    async def get_item(item_id: str, current_user: dict = Depends(read_access)):
        async with database.connect() as db:
            async with db.execute(f"SELECT * FROM {table} WHERE id=?", (item_id,)) as cur:
                row = await cur.fetchone()
                if not row:
                    raise HTTPException(status_code=404)
                return row_to_dict(row, cur)

    @app.delete(f"/api/{route_name}/{{item_id}}")
    async def delete_item(item_id: str, current_user: dict = Depends(manage_access)):
        async with database.connect() as db:
            cur = await db.execute(f"DELETE FROM {table} WHERE id=?", (item_id,))
            deleted = cur.rowcount
            await db.commit()
        if not deleted:
            raise HTTPException(status_code=404, detail="Enregistrement introuvable")
        return {"message": "Deleted"}

    @app.put(f"/api/{route_name}/{{item_id}}")
    async def update_item(item_id: str, body: dict, current_user: dict = Depends(manage_access)):
        updates = {k: v for k, v in body.items() if k in fields}
        if not updates:
            return {"message": "Nothing to update"}
        async with database.connect() as db:
            async with db.execute(f"SELECT {','.join(fields)} FROM {table} WHERE id=?", (item_id,)) as cur:
                row = await cur.fetchone()
                if row is None:
                    raise HTTPException(status_code=404, detail="Enregistrement introuvable")
                record = row_to_dict(row, cur)
            try:
                validated = ModelClass.model_validate({**record, **updates}).model_dump()
            except ValidationError as error:
                raise HTTPException(status_code=422, detail="Valeurs de mise à jour invalides") from error
            updates = {field: validated[field] for field in updates}
            if "photos" in updates:
                updates["photos"] = json.dumps(updates["photos"])
            if table == "hse_checklists":
                updates.update(status="pending", reviewed_by=None, reviewed_at=None)
            set_clause = ", ".join(f"{key}=?" for key in updates)
            await db.execute(f"UPDATE {table} SET {set_clause} WHERE id=?", (*updates.values(), item_id))
            await db.commit()
        return {"message": "Updated"}


MODULES_CONFIG = [
    ("work-progress", "work_progress", WorkProgressCreate,
     ["peg_id", "activity", "team", "progress_percent", "status", "start_date", "end_date", "notes"]),
    ("drilling", "drilling", DrillingCreate,
     ["peg_id", "hole_id", "depth_m", "diameter_mm", "rock_type", "status", "date", "operator", "notes"]),
    ("blasting", "blasting", BlastingCreate,
     ["peg_id", "blast_id", "explosives_kg", "holes_count", "date", "status", "result", "advance_after_blast_m", "reentry_minutes", "notes"]),
    ("production", "production", ProductionCreate,
     ["peg_id", "date", "material_type", "volume_m3", "tonnage", "equipment_id", "shift", "notes"]),
    ("equipment", "equipment", EquipmentCreate,
     ["equipment_id", "name", "type", "status", "hours_used", "next_service_date", "location", "notes"]),
    ("labor", "labor", LaborCreate,
     ["employee_id", "name", "role", "team", "shift", "hours_worked", "date", "peg_id", "origin_status", "contract_type", "notes"]),
    ("hse", "hse", HSECreate,
     ["incident_id", "type", "severity", "description", "location", "date", "reported_by", "status", "corrective_action"]),
    ("geology", "geology", GeologyCreate,
     ["sample_id", "peg_id", "depth_from", "depth_to", "rock_type", "grade_au_gt", "grade_cu_pct", "grade_co_pct", "grade_coltan_gt", "date", "geologist", "notes"]),
    ("support", "support", SupportCreate,
     ["ticket_id", "category", "priority", "description", "requested_by", "assigned_to", "status", "date_created", "date_resolved"]),
    ("financial", "financial", FinancialCreate,
     ["record_id", "date", "category", "currency", "description", "amount", "amount_usd", "peg_id", "approved_by", "notes"]),
    ("peg-advances", "peg_advances", PegAdvanceCreate,
     ["peg_id", "shift", "date", "drilled_meters", "blasted_holes", "mucked_tonnage", "notes"]),
    ("incidents", "incidents", IncidentCreate,
     ["title", "description", "severity", "location", "date", "reported_by", "status"]),
    ("hse-checklists", "hse_checklists", HSEChecklistCreate,
     ["peg_id", "shift", "date", "face_safe", "ventilation_ok", "gas_checked", "water_sprayed", "supports_ok", "notes",
      "shift_boss", "pic", "gas_ch4", "gas_co", "gas_o2", "reentry_minutes"]),
    ("equipment-pannes", "equipment_pannes", EquipmentPanneCreate,
     ["equipment_id", "issue_type", "description", "reported_date", "reported_by", "status", "photo", "photos"]),
    ("mini-reports", "mini_reports", MiniReportCreate,
     ["shift", "date", "peg_id", "weather_conditions", "safety_summary", "production_summary", "issues_encountered", "submitted_by"]),
    ("pto", "pto", PtoCreate,
     ["employee_id", "employee_name", "date", "leave_type", "days", "status", "notes"]),
    ("face-examinations", "face_examinations", FaceExaminationCreate,
     ["peg_id", "date", "examiner", "ground_condition", "hazards_observed", "ventilation_ok", "gas_readings", "action_required", "status", "photo"]),
    ("ground-support", "ground_support", GroundSupportCreate,
     ["peg_id", "support_type", "quantity", "date_installed", "state", "shotcrete_m3", "concrete_m3", "notes"]),
]

for route_name, table, ModelClass, fields in MODULES_CONFIG:
    make_generic_routes(route_name, table, ModelClass, fields)


# ─── Reports ──────────────────────────────────────────────────────────────────
@app.get("/api/reports/summary")
async def reports_summary(current_user: dict = Depends(DASHBOARD_READERS)):
    async with database.connect() as db:
        async def count(table, where="1=1"):
            async with db.execute(f"SELECT COUNT(*) FROM {table} WHERE {where}") as c:
                return (await c.fetchone())[0]

        async def group(table, col):
            async with db.execute(f"SELECT {col}, COUNT(*) FROM {table} GROUP BY {col}") as c:
                return {r[0]: r[1] for r in await c.fetchall()}

        async def sum_group(table, group_col, val_col):
            async with db.execute(f"SELECT {group_col}, SUM({val_col}) FROM {table} GROUP BY {group_col}") as c:
                return {r[0]: round(r[1] or 0, 2) for r in await c.fetchall()}

        async def scalar(sql):
            async with db.execute(sql) as c:
                r = await c.fetchone()
                return r[0] or 0 if r else 0

        return {
            "pegs_summary": {
                "total": await count("pegs"),
                "by_status": await group("pegs", "status"),
                "by_zone": await group("pegs", "zone"),
            },
            "production_summary": {
                "total_tonnage": round(await scalar("SELECT SUM(tonnage) FROM production"), 2),
                "total_volume_m3": round(await scalar("SELECT SUM(volume_m3) FROM production"), 2),
                "by_material": await sum_group("production", "material_type", "tonnage"),
            },
            "safety_summary": {
                "total_incidents": await count(ALL_INCIDENTS),
                "by_type": await group(ALL_INCIDENTS, "type"),
                "by_severity": await group(ALL_INCIDENTS, "severity"),
            },
            "financial_summary": {
                "total_expenditure": round(await scalar(f"SELECT SUM({COST_USD}) FROM financial"), 2),
                "by_category": await sum_group("financial", "category", COST_USD),
            }
        }

@app.get("/api/supervisor/alerts")
async def supervisor_alerts(current_user: dict = Depends(MANAGERS)):
    async with database.connect() as db:
        async with db.execute("SELECT * FROM incidents WHERE status <> 'closed' ORDER BY created_at DESC LIMIT 100") as cur:
            incidents = rows_to_list(await cur.fetchall(), cur)
        async with db.execute(
            "SELECT id, equipment_id, issue_type, description, reported_date, "
            "reported_by, status, created_at, created_by "
            "FROM equipment_pannes WHERE status='open' ORDER BY created_at DESC LIMIT 100"
        ) as cur:
            pannes = rows_to_list(await cur.fetchall(), cur)
    return {"incidents": incidents, "pannes": pannes}

class HSEReview(BaseModel):
    decision: str  # approved | rejected


@app.post("/api/hse-checklists/{item_id}/review")
async def review_hse(item_id: str, body: HSEReview, current_user: dict = Depends(require_role("supervisor", "admin"))):
    """Validation « Face Safe » par le superviseur : statut + auteur + date, cote serveur."""
    if body.decision not in ("approved", "rejected"):
        raise HTTPException(status_code=422, detail="Décision invalide")
    async with database.connect() as db:
        async with db.execute("SELECT created_by FROM hse_checklists WHERE id=?", (item_id,)) as cur:
            author = await cur.fetchone()
        if author is None:
            raise HTTPException(status_code=404, detail="Déclaration introuvable")
        if body.decision == "approved":
            if not author[0]:
                raise HTTPException(status_code=409, detail="Le déclarant doit être identifié avant validation")
            if author[0].strip().lower() == current_user["email"].strip().lower():
                raise HTTPException(status_code=403, detail="Un autre responsable doit valider cette déclaration")
        await db.execute(
            "UPDATE hse_checklists SET status=?, reviewed_by=?, reviewed_at=? WHERE id=?",
            (body.decision, current_user.get("email"), datetime.now(timezone.utc).isoformat(), item_id),
        )
        await db.commit()
    return {"message": "Déclaration mise à jour", "status": body.decision}


# /api/sync a ete supprimee (audit) : elle inserait des noms de colonnes
# fournis par le client dans le SQL (injection) et pouvait ecrire dans la
# table users (creation d'un compte admin). Le frontend ne l'utilisait pas :
# la file hors-ligne rejoue les requetes normales (utils/offlineSync.js).

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("server:app", host="0.0.0.0", port=8001, reload=True)
