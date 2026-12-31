from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from datetime import datetime
import os
import socket
import threading
import time
import requests
from pathlib import Path
from dotenv import load_dotenv
from databricks import sql

try:
    from .auth import (
        approve_user,
        authenticate_user,
        create_access_token,
        create_approved_user,
        get_current_user,
        init_user_db,
        list_all_users,
        register_pending_user,
        reject_user,
        require_owner,
        require_pipeline_trigger_access,
        reset_user_password,
        set_pipeline_trigger_access,
        set_user_active_status,
    )
    from .email_service import (
        send_account_status_email,
        send_registration_notification,
    )
except ImportError:
    from auth import (
        approve_user,
        authenticate_user,
        create_access_token,
        create_approved_user,
        get_current_user,
        init_user_db,
        list_all_users,
        register_pending_user,
        reject_user,
        require_owner,
        require_pipeline_trigger_access,
        reset_user_password,
        set_pipeline_trigger_access,
        set_user_active_status,
    )
    from email_service import (
        send_account_status_email,
        send_registration_notification,
    )

app = FastAPI(
    title="Smart City Data Platform",
    description="API for traffic, weather and air quality analytics",
    version="1.1"
)

# Load environment variables from backend/.env and root .env (fallback for OpenAQ metadata)
backend_dir = Path(__file__).resolve().parent
load_dotenv(backend_dir / ".env")
load_dotenv(backend_dir.parent / ".env", override=False)

# Configure CORS for production & local frontend origins
default_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]
cors_env = os.getenv("CORS_ORIGINS", "")
allowed_origins = (
    [o.strip() for o in cors_env.split(",") if o.strip()]
    if cors_env.strip()
    else default_origins
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["*"],
)

# In-memory cache for sensor metadata lookups (avoids repeated external API calls)
_sensor_metadata_cache = {}

# Thread-safe TTL cache for Databricks & status endpoints (reduces SQL Warehouse load)
API_CACHE_TTL_SECONDS = max(5, int(os.getenv("API_CACHE_TTL_SECONDS", "45")))
_ttl_cache = {}
_ttl_cache_lock = threading.Lock()


def _cache_get(key: str):
    with _ttl_cache_lock:
        entry = _ttl_cache.get(key)
        if not entry:
            return None
        expires_at, value = entry
        if time.monotonic() >= expires_at:
            _ttl_cache.pop(key, None)
            return None
        return value


def _cache_set(key: str, value, ttl_seconds: int = API_CACHE_TTL_SECONDS):
    with _ttl_cache_lock:
        _ttl_cache[key] = (time.monotonic() + ttl_seconds, value)


def _cache_invalidate(*keys: str):
    with _ttl_cache_lock:
        for key in keys:
            _ttl_cache.pop(key, None)

# Ensure the SQLite approved-users database exists at startup
init_user_db()


class LoginRequest(BaseModel):
    username: str
    password: str


class RegisterRequest(BaseModel):
    full_name: str
    email: str
    password: str


class CreateUserRequest(BaseModel):
    email: str
    temporary_password: str
    full_name: str = ""


class UpdateUserStatusRequest(BaseModel):
    is_approved: bool


class UpdatePipelineAccessRequest(BaseModel):
    can_trigger_pipeline: bool


class ResetPasswordRequest(BaseModel):
    temporary_password: str


@app.post("/auth/register", status_code=201)
def register(payload: RegisterRequest, background_tasks: BackgroundTasks):
    """
    Public registration endpoint. Always creates a PENDING account with
    role='user' and notifies the project owner by email. Never auto-approves.
    """
    user = register_pending_user(
        full_name=payload.full_name,
        email=payload.email,
        password=payload.password,
    )
    background_tasks.add_task(
        send_registration_notification,
        user["full_name"],
        user["email"],
        user["created_at"],
    )
    return {
        "status": "pending_approval",
        "message": "Your access request has been submitted and is pending project owner approval.",
        "user": {
            "id": user["id"],
            "full_name": user["full_name"],
            "email": user["email"],
            "role": user["role"],
            "approval_status": user["approval_status"],
        },
    }


@app.post("/auth/login")
def login(payload: LoginRequest):
    user = authenticate_user(payload.username, payload.password)
    token, expires_in = create_access_token(user)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": expires_in,
        "user": user,
    }


@app.get("/auth/me")
def read_current_user(current_user: dict = Depends(get_current_user)):
    return {"user": current_user}


# ---------------- OWNER-ONLY USER MANAGEMENT APIS ----------------

@app.get("/admin/users")
def admin_list_users(_owner: dict = Depends(require_owner)):
    return {"users": list_all_users()}


@app.post("/admin/users", status_code=201)
def admin_create_user(payload: CreateUserRequest, _owner: dict = Depends(require_owner)):
    user = create_approved_user(
        email=payload.email,
        temporary_password=payload.temporary_password,
        is_owner=False,
        full_name=payload.full_name or None,
    )
    return {"status": "created", "user": user}


@app.post("/admin/users/{user_id}/approve")
def admin_approve_user(
    user_id: int,
    background_tasks: BackgroundTasks,
    _owner: dict = Depends(require_owner),
):
    user = approve_user(user_id=user_id)
    background_tasks.add_task(
        send_account_status_email,
        user["email"],
        user["full_name"],
        "approved",
    )
    return {"status": "approved", "user": user}


@app.post("/admin/users/{user_id}/reject")
def admin_reject_user(
    user_id: int,
    background_tasks: BackgroundTasks,
    _owner: dict = Depends(require_owner),
):
    user = reject_user(user_id=user_id)
    background_tasks.add_task(
        send_account_status_email,
        user["email"],
        user["full_name"],
        "rejected",
    )
    return {"status": "rejected", "user": user}


@app.patch("/admin/users/{user_id}/pipeline-access")
def admin_update_pipeline_access(
    user_id: int,
    payload: UpdatePipelineAccessRequest,
    background_tasks: BackgroundTasks,
    _owner: dict = Depends(require_owner),
):
    user = set_pipeline_trigger_access(
        user_id=user_id,
        enabled=payload.can_trigger_pipeline,
    )
    background_tasks.add_task(
        send_account_status_email,
        user["email"],
        user["full_name"],
        "operator_granted" if payload.can_trigger_pipeline else "operator_revoked",
    )
    return {"status": "updated", "user": user}


@app.patch("/admin/users/{user_id}/status")
def admin_update_user_status(
    user_id: int,
    payload: UpdateUserStatusRequest,
    background_tasks: BackgroundTasks,
    owner: dict = Depends(require_owner),
):
    user = set_user_active_status(
        user_id=user_id,
        is_approved=payload.is_approved,
        actor_id=owner["id"],
    )
    background_tasks.add_task(
        send_account_status_email,
        user["email"],
        user["full_name"],
        "restored" if payload.is_approved else "revoked",
    )
    return {"status": "updated", "user": user}


@app.post("/admin/users/{user_id}/reset-password")
def admin_reset_password(
    user_id: int,
    payload: ResetPasswordRequest,
    _owner: dict = Depends(require_owner),
):
    user = reset_user_password(
        user_id=user_id,
        temporary_password=payload.temporary_password,
    )
    return {"status": "password_reset", "user": user}


# Databricks connection
def get_db_connection():

    hostname = os.getenv("DATABRICKS_SERVER_HOSTNAME")
    http_path = os.getenv("DATABRICKS_HTTP_PATH")
    token = os.getenv("DATABRICKS_TOKEN")

    if not hostname:
        raise ValueError("DATABRICKS_SERVER_HOSTNAME is missing")

    if not http_path:
        raise ValueError("DATABRICKS_HTTP_PATH is missing")

    if not token:
        raise ValueError("DATABRICKS_TOKEN is missing")

    return sql.connect(
        server_hostname=hostname,
        http_path=http_path,
        access_token=token
    )


@app.get("/")
def home():
    return {
        "message": "Smart City Data Platform API is running!"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "Smart City Backend"
    }


# Sample traffic data
@app.get("/traffic")
def get_traffic():
    return {
        "city": "Hyderabad",
        "average_vehicle_count": 206.4,
        "average_traffic_speed": 51.8,
        "status": "normal"
    }


# Sample weather data
@app.get("/weather")
def get_weather():
    return {
        "city": "Hyderabad",
        "average_temperature": 23.17,
        "average_humidity": 57.33,
        "average_wind_speed": 7.03
    }


# Sample air quality data
@app.get("/air-quality")
def get_air_quality():
    return {
        "city": "Hyderabad",
        "average_sensor_value": 43.0,
        "total_measurements": 1,
        "status": "available"
    }


# Test Databricks connection
@app.get("/test-databricks")
def test_databricks():

    connection = None

    try:
        connection = get_db_connection()

        return {
            "status": "success",
            "message": "Connected to Databricks SQL Warehouse!"
        }

    except Exception as e:
        return {
            "status": "failed",
            "error": str(e)
        }

    finally:
        if connection is not None:
            connection.close()


@app.get("/traffic-live")
def get_live_traffic(refresh: bool = Query(default=False)):
    if not refresh:
        cached = _cache_get("traffic_live")
        if cached is not None:
            return cached

    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        cursor.execute("""
            SELECT *
            FROM smartcity_catalog.smartcity.gold_traffic_analytics
            LIMIT 100
        """)

        columns = [desc[0] for desc in cursor.description]
        rows = cursor.fetchall()

        data = [
            dict(zip(columns, row))
            for row in rows
        ]
        _cache_set("traffic_live", data)
        return data

    except Exception as e:
        return {
            "status": "failed",
            "error": str(e)
        }

    finally:
        if cursor is not None:
            cursor.close()

        if connection is not None:
            connection.close()


@app.get("/weather-live")
def get_live_weather(refresh: bool = Query(default=False)):
    if not refresh:
        cached = _cache_get("weather_live")
        if cached is not None:
            return cached

    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        cursor.execute("""
            SELECT *
            FROM smartcity_catalog.smartcity.gold_weather_analytics
            LIMIT 100
        """)

        columns = [desc[0] for desc in cursor.description]
        rows = cursor.fetchall()

        data = [
            dict(zip(columns, row))
            for row in rows
        ]
        _cache_set("weather_live", data)
        return data

    except Exception as e:
        return {
            "status": "failed",
            "error": str(e)
        }

    finally:
        if cursor is not None:
            cursor.close()

        if connection is not None:
            connection.close()


@app.get("/air-quality-live")
def get_live_air_quality(refresh: bool = Query(default=False)):
    if not refresh:
        cached = _cache_get("air_quality_live")
        if cached is not None:
            return cached

    connection = None
    cursor = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        cursor.execute("""
            SELECT *
            FROM smartcity_catalog.smartcity.gold_air_quality_analytics
            LIMIT 100
        """)

        columns = [desc[0] for desc in cursor.description]
        rows = cursor.fetchall()

        data = [
            dict(zip(columns, row))
            for row in rows
        ]
        _cache_set("air_quality_live", data)
        return data

    except Exception as e:
        return {
            "status": "failed",
            "error": str(e)
        }

    finally:
        if cursor is not None:
            cursor.close()

        if connection is not None:
            connection.close()


# ---------------- NEW ENDPOINTS: HISTORY, METADATA & PIPELINE STATUS ----------------

def _check_tcp_port(host: str, port: int, timeout: float = 1.5):
    start = time.monotonic()
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.settimeout(timeout)
    try:
        sock.connect((host, port))
        latency_ms = round((time.monotonic() - start) * 1000, 1)
        return True, latency_ms, None
    except Exception as exc:
        return False, None, str(exc)
    finally:
        sock.close()


@app.get("/weather-history")
def get_weather_history(refresh: bool = Query(default=False)):
    if not refresh:
        cached = _cache_get("weather_history")
        if cached is not None:
            return cached

    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor()
        cursor.execute("""
            SELECT
                city,
                temperature,
                humidity,
                wind_speed,
                weather_timestamp
            FROM smartcity_catalog.smartcity.silver_weather
            ORDER BY weather_timestamp ASC
            LIMIT 200
        """)
        columns = [desc[0] for desc in cursor.description]
        rows = cursor.fetchall()
        data = [
            {
                col: (val.isoformat() if hasattr(val, "isoformat") else val)
                for col, val in zip(columns, row)
            }
            for row in rows
        ]
        _cache_set("weather_history", data)
        return data
    except Exception as e:
        return {"status": "failed", "error": str(e)}
    finally:
        if cursor is not None:
            cursor.close()
        if connection is not None:
            connection.close()


@app.get("/air-quality-history")
def get_air_quality_history(refresh: bool = Query(default=False)):
    if not refresh:
        cached = _cache_get("air_quality_history")
        if cached is not None:
            return cached

    connection = None
    cursor = None
    try:
        connection = get_db_connection()
        cursor = connection.cursor()
        cursor.execute("""
            SELECT
                location_id,
                sensor_id,
                value,
                measurement_time,
                ingestion_time
            FROM smartcity_catalog.smartcity.silver_air_quality
            ORDER BY measurement_time ASC
            LIMIT 200
        """)
        columns = [desc[0] for desc in cursor.description]
        rows = cursor.fetchall()
        data = [
            {
                col: (val.isoformat() if hasattr(val, "isoformat") else val)
                for col, val in zip(columns, row)
            }
            for row in rows
        ]
        _cache_set("air_quality_history", data)
        return data
    except Exception as e:
        return {"status": "failed", "error": str(e)}
    finally:
        if cursor is not None:
            cursor.close()
        if connection is not None:
            connection.close()


@app.get("/sensor-metadata/{sensor_id}")
def get_sensor_metadata(sensor_id: int):
    if sensor_id in _sensor_metadata_cache:
        return _sensor_metadata_cache[sensor_id]

    api_key = os.getenv("OPENAQ_API_KEY")
    headers = {"X-API-Key": api_key} if api_key else {}

    try:
        response = requests.get(
            f"https://api.openaq.org/v3/sensors/{sensor_id}",
            headers=headers,
            timeout=10,
        )
        if response.status_code != 200:
            return {
                "sensor_id": sensor_id,
                "status": "unavailable",
                "detail": f"OpenAQ returned HTTP {response.status_code}",
            }

        results = response.json().get("results", [])
        if not results:
            return {
                "sensor_id": sensor_id,
                "status": "unavailable",
                "detail": "No sensor metadata returned by OpenAQ",
            }

        param = results[0].get("parameter") or {}
        payload = {
            "sensor_id": sensor_id,
            "status": "verified",
            "source": "OpenAQ v3",
            "parameter": param.get("name"),
            "display_name": param.get("displayName"),
            "units": param.get("units"),
            "name": results[0].get("name"),
        }
        _sensor_metadata_cache[sensor_id] = payload
        return payload
    except Exception as exc:
        return {
            "sensor_id": sensor_id,
            "status": "unavailable",
            "detail": str(exc),
        }


@app.get("/pipeline-status")
def get_pipeline_status(refresh: bool = Query(default=False)):
    if not refresh:
        cached = _cache_get("pipeline_status")
        if cached is not None:
            return cached

    services = {}

    # 1. FastAPI Backend (always healthy if responding)
    services["fastapi"] = {
        "name": "FastAPI Backend",
        "status": "healthy",
        "detail": "REST API responding normally",
        "source": "GET /health",
    }

    # 2. Kafka Broker (TCP connectivity probe)
    kafka_host = os.getenv("KAFKA_HOST", "127.0.0.1")
    kafka_port = int(os.getenv("KAFKA_PORT", "9092"))
    kafka_ok, kafka_ms, kafka_err = _check_tcp_port(kafka_host, kafka_port, timeout=1.5)
    services["kafka"] = {
        "name": "Kafka Ingestion",
        "status": "healthy" if kafka_ok else "offline",
        "latency_ms": kafka_ms,
        "detail": (
            f"Broker reachable at {kafka_host}:{kafka_port} ({kafka_ms} ms)"
            if kafka_ok
            else f"Unreachable at {kafka_host}:{kafka_port}: {kafka_err}"
        ),
        "source": f"TCP probe {kafka_host}:{kafka_port}",
    }

    # 3. Airflow Webserver & Scheduler (official /health endpoint)
    airflow_url = os.getenv("AIRFLOW_HEALTH_URL", "http://127.0.0.1:8080/health")
    try:
        af_res = requests.get(airflow_url, timeout=2.5)
        if af_res.status_code == 200:
            af_data = af_res.json()
            db_status = (af_data.get("metadatabase") or {}).get("status")
            sched_status = (af_data.get("scheduler") or {}).get("status")
            sched_hb = (af_data.get("scheduler") or {}).get("latest_scheduler_heartbeat")
            is_healthy = db_status == "healthy" and sched_status == "healthy"
            services["airflow"] = {
                "name": "Airflow Orchestration",
                "status": "healthy" if is_healthy else "degraded",
                "detail": f"Metadatabase: {db_status or 'unknown'}, Scheduler: {sched_status or 'unknown'}",
                "last_updated": sched_hb,
                "source": "GET :8080/health",
            }
        else:
            services["airflow"] = {
                "name": "Airflow Orchestration",
                "status": "offline",
                "detail": f"Airflow returned HTTP {af_res.status_code}",
                "source": "GET :8080/health",
            }
    except Exception as exc:
        services["airflow"] = {
            "name": "Airflow Orchestration",
            "status": "offline",
            "detail": f"Airflow health unreachable: {exc}",
            "source": "GET :8080/health",
        }

    # 4. Databricks SQL Warehouse + Medallion Table Checks
    connection = None
    cursor = None
    try:
        t0 = time.monotonic()
        connection = get_db_connection()
        cursor = connection.cursor()
        cursor.execute("SELECT 1")
        cursor.fetchone()
        db_ms = round((time.monotonic() - t0) * 1000, 1)

        services["databricks"] = {
            "name": "Databricks Processing",
            "status": "healthy",
            "latency_ms": db_ms,
            "detail": f"SQL Warehouse responsive ({db_ms} ms)",
            "source": "Databricks SQL SELECT 1",
        }

        # Bronze Layer check
        try:
            cursor.execute("""
                SELECT COUNT(*) AS row_count, MAX(ingestion_time) AS latest_time
                FROM smartcity_catalog.smartcity.bronze_smartcity_events
            """)
            row_count, latest_time = cursor.fetchone()
            services["bronze"] = {
                "name": "Bronze Layer",
                "status": "healthy" if row_count > 0 else "empty",
                "row_count": int(row_count),
                "last_updated": latest_time.isoformat() if hasattr(latest_time, "isoformat") else None,
                "detail": f"{row_count} events in bronze_smartcity_events",
                "source": "smartcity.bronze_smartcity_events",
            }
        except Exception as exc:
            services["bronze"] = {
                "name": "Bronze Layer",
                "status": "offline",
                "detail": str(exc),
                "source": "smartcity.bronze_smartcity_events",
            }

        # Silver Layer check
        try:
            silver_counts = {}
            for tbl in ("silver_traffic", "silver_weather", "silver_air_quality"):
                cursor.execute(f"SELECT COUNT(*) FROM smartcity_catalog.smartcity.{tbl}")
                silver_counts[tbl] = int(cursor.fetchone()[0])
            total_silver = sum(silver_counts.values())
            services["silver"] = {
                "name": "Silver Layer",
                "status": "healthy" if total_silver > 0 else "empty",
                "row_count": total_silver,
                "detail": (
                    f"Traffic: {silver_counts['silver_traffic']}, "
                    f"Weather: {silver_counts['silver_weather']}, "
                    f"AQ: {silver_counts['silver_air_quality']}"
                ),
                "source": "smartcity.silver_*",
            }
        except Exception as exc:
            services["silver"] = {
                "name": "Silver Layer",
                "status": "offline",
                "detail": str(exc),
                "source": "smartcity.silver_*",
            }

        # Gold Layer check
        try:
            gold_counts = {}
            for tbl in (
                "gold_traffic_analytics",
                "gold_weather_analytics",
                "gold_air_quality_analytics",
                "gold_smartcity_summary",
            ):
                cursor.execute(f"SELECT COUNT(*) FROM smartcity_catalog.smartcity.{tbl}")
                gold_counts[tbl] = int(cursor.fetchone()[0])
            total_gold = sum(gold_counts.values())
            services["gold"] = {
                "name": "Gold Layer",
                "status": "healthy" if total_gold > 0 else "empty",
                "row_count": total_gold,
                "detail": (
                    f"Traffic: {gold_counts['gold_traffic_analytics']}, "
                    f"Weather: {gold_counts['gold_weather_analytics']}, "
                    f"AQ: {gold_counts['gold_air_quality_analytics']}, "
                    f"Summary: {gold_counts['gold_smartcity_summary']}"
                ),
                "source": "smartcity.gold_*",
            }
        except Exception as exc:
            services["gold"] = {
                "name": "Gold Layer",
                "status": "offline",
                "detail": str(exc),
                "source": "smartcity.gold_*",
            }

    except Exception as exc:
        services["databricks"] = {
            "name": "Databricks Processing",
            "status": "offline",
            "detail": str(exc),
            "source": "Databricks SQL Warehouse",
        }
        for key, label in (
            ("bronze", "Bronze Layer"),
            ("silver", "Silver Layer"),
            ("gold", "Gold Layer"),
        ):
            services[key] = {
                "name": label,
                "status": "unavailable",
                "detail": "Databricks SQL Warehouse unreachable",
                "source": f"smartcity.{key}_*",
            }
    finally:
        if cursor is not None:
            cursor.close()
        if connection is not None:
            connection.close()

    payload = {
        "checked_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "cache_ttl_seconds": API_CACHE_TTL_SECONDS,
        "services": services,
    }
    _cache_set("pipeline_status", payload)
    return payload


# ---------------- AIRFLOW DAG TRIGGER & LATEST RUN STATUS ----------------

AIRFLOW_DAG_ID = "smartcity_pipeline"


def _get_airflow_api_config():
    base_url = os.getenv("AIRFLOW_API_BASE_URL", "http://127.0.0.1:8080/api/v1").rstrip("/")
    username = os.getenv("AIRFLOW_API_USERNAME")
    password = os.getenv("AIRFLOW_API_PASSWORD")
    if not username or not password:
        raise HTTPException(
            status_code=503,
            detail="Airflow API credentials are not configured in backend/.env.",
        )
    return base_url, (username, password)


def _format_dag_run(run: dict):
    start_date = run.get("start_date")
    end_date = run.get("end_date")
    duration_seconds = None
    if start_date and end_date:
        try:
            start_dt = datetime.fromisoformat(start_date.replace("Z", "+00:00"))
            end_dt = datetime.fromisoformat(end_date.replace("Z", "+00:00"))
            duration_seconds = max(0, round((end_dt - start_dt).total_seconds()))
        except Exception:
            duration_seconds = None

    conf = run.get("conf") or {}
    triggered_by = conf.get("triggered_by") if isinstance(conf, dict) else None
    if not triggered_by:
        triggered_by = "Airflow UI / Manual" if run.get("external_trigger") else "Scheduler"

    return {
        "dag_id": run.get("dag_id", AIRFLOW_DAG_ID),
        "dag_run_id": run.get("dag_run_id"),
        "state": run.get("state"),
        "logical_date": run.get("logical_date") or run.get("execution_date"),
        "start_date": start_date,
        "end_date": end_date,
        "duration_seconds": duration_seconds,
        "triggered_by": triggered_by,
        "external_trigger": run.get("external_trigger"),
    }


@app.get("/pipeline/runs")
def get_pipeline_runs(limit: int = Query(default=10, ge=1, le=25)):
    base_url, auth = _get_airflow_api_config()
    try:
        res = requests.get(
            f"{base_url}/dags/{AIRFLOW_DAG_ID}/dagRuns",
            params={"order_by": "-execution_date", "limit": limit},
            auth=auth,
            timeout=10,
        )
        if res.status_code == 401:
            raise HTTPException(status_code=502, detail="Airflow API authentication failed.")
        if res.status_code != 200:
            raise HTTPException(
                status_code=502,
                detail=f"Airflow returned HTTP {res.status_code} when reading DAG runs.",
            )
        runs = res.json().get("dag_runs") or []
        return {
            "dag_id": AIRFLOW_DAG_ID,
            "count": len(runs),
            "runs": [_format_dag_run(r) for r in runs],
        }
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Unable to reach Airflow REST API at the configured address.",
        )


@app.get("/pipeline/runs/latest")
def get_latest_pipeline_run():
    base_url, auth = _get_airflow_api_config()
    try:
        res = requests.get(
            f"{base_url}/dags/{AIRFLOW_DAG_ID}/dagRuns",
            params={"order_by": "-execution_date", "limit": 1},
            auth=auth,
            timeout=10,
        )
        if res.status_code == 401:
            raise HTTPException(status_code=502, detail="Airflow API authentication failed.")
        if res.status_code != 200:
            raise HTTPException(
                status_code=502,
                detail=f"Airflow returned HTTP {res.status_code} when reading DAG runs.",
            )
        runs = res.json().get("dag_runs") or []
        if not runs:
            return {"status": "none", "run": None}
        return {"status": "ok", "run": _format_dag_run(runs[0])}
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Unable to reach Airflow REST API at the configured address.",
        )


@app.post("/pipeline/trigger")
def trigger_pipeline(current_user: dict = Depends(require_pipeline_trigger_access)):
    base_url, auth = _get_airflow_api_config()
    try:
        # Prevent accidental duplicate runs if one is already queued or running
        latest_res = requests.get(
            f"{base_url}/dags/{AIRFLOW_DAG_ID}/dagRuns",
            params={"order_by": "-execution_date", "limit": 1},
            auth=auth,
            timeout=10,
        )
        if latest_res.status_code == 401:
            raise HTTPException(status_code=502, detail="Airflow API authentication failed.")
        if latest_res.status_code == 200:
            runs = latest_res.json().get("dag_runs") or []
            if runs and runs[0].get("state") in ("queued", "running"):
                raise HTTPException(
                    status_code=409,
                    detail={
                        "message": f"Pipeline is already {runs[0].get('state')}.",
                        "run": _format_dag_run(runs[0]),
                    },
                )

        # Trigger the existing Airflow DAG asynchronously with authenticated user audit tag
        trigger_res = requests.post(
            f"{base_url}/dags/{AIRFLOW_DAG_ID}/dagRuns",
            json={
                "conf": {
                    "triggered_by": current_user["username"],
                    "source": "smart_city_dashboard",
                }
            },
            auth=auth,
            timeout=15,
        )
        if trigger_res.status_code == 401:
            raise HTTPException(status_code=502, detail="Airflow API authentication failed.")
        if trigger_res.status_code not in (200, 201):
            raise HTTPException(
                status_code=502,
                detail=f"Airflow rejected trigger request (HTTP {trigger_res.status_code}).",
            )

        _cache_invalidate("pipeline_status")
        return {
            "status": "triggered",
            "triggered_by": current_user["username"],
            "run": _format_dag_run(trigger_res.json()),
        }
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Unable to reach Airflow REST API to trigger the pipeline.",
        )
