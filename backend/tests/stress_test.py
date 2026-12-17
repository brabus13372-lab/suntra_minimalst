from __future__ import annotations

import argparse
import asyncio
import math
import sys
import time
from dataclasses import dataclass, field
from typing import Any

import httpx


ORG_A_EMAIL = "demo@vector-supply.ru"
ORG_A_EXPECTED_NAME = "ООО «Вектор Промышленные Поставки»"
ORG_B_EMAIL = "support@medlogistic.ru"
ORG_B_EXPECTED_NAME = "АО «МедЛогистик Групп»"
CLIENT_PASSWORD = "suntra-demo"

ADMIN_EMAIL = "admin@suntra.ai"
ADMIN_PASSWORD = "suntra-ops-admin"

SANDBOX_PII_PAYLOAD = {
    "input": (
        "Меня зовут Иванов Пётр Сергеевич, телефон +7 916 555-12-34, "
        "email p.ivanov@mail.ru, ИНН 7708412930, нужна скидка 15%"
    )
}


@dataclass
class TenantContext:
    label: str
    client: httpx.AsyncClient
    expected_org_name: str
    expected_profile_id: str
    first_dialog_id: str | None = None
    first_message_id: str | None = None


@dataclass
class StressStats:
    total_requests: int = 0
    ok_200: int = 0
    errors_5xx: int = 0
    cross_tenant_leaks: int = 0
    unexpected_errors: int = 0
    bf_429_count: int = 0
    latencies_ms: list[float] = field(default_factory=list)


def _percentile(sorted_values: list[float], pct: float) -> float:
    if not sorted_values:
        return 0.0
    idx = min(len(sorted_values) - 1, max(0, math.ceil((pct / 100.0) * len(sorted_values)) - 1))
    return sorted_values[idx]


async def _authenticate_tenant(
    base_url: str,
    label: str,
    email: str,
    password: str,
    expected_org_name: str,
    limits: httpx.Limits,
) -> TenantContext:
    client = httpx.AsyncClient(
        base_url=base_url,
        limits=limits,
        timeout=httpx.Timeout(30.0),
        trust_env=False,
    )
    login_resp = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    if login_resp.status_code != 200:
        await client.aclose()
        raise RuntimeError(f"Failed login for {email}: HTTP {login_resp.status_code} {login_resp.text}")

    session: dict[str, Any] = login_resp.json()
    org_name = str(session.get("organizationName", ""))
    if org_name != expected_org_name:
        await client.aclose()
        raise RuntimeError(
            f"Unexpected org name for {email}: expected {expected_org_name!r}, got {org_name!r}"
        )

    profile_id = str(session.get("activeProfileId", ""))
    dialogs_resp = await client.get("/api/v1/portal/dialogs")
    if dialogs_resp.status_code != 200:
        await client.aclose()
        raise RuntimeError(f"Failed initial dialogs fetch for {email}: HTTP {dialogs_resp.status_code}")

    dialogs = dialogs_resp.json()
    first_dialog_id: str | None = None
    first_message_id: str | None = None
    if dialogs and isinstance(dialogs, list):
        first_dialog_id = dialogs[0]["id"]
        msgs = dialogs[0].get("messages") or []
        if msgs:
            first_message_id = msgs[0]["id"]

    return TenantContext(
        label=label,
        client=client,
        expected_org_name=org_name,
        expected_profile_id=profile_id,
        first_dialog_id=first_dialog_id,
        first_message_id=first_message_id,
    )


async def _authenticate_admin(base_url: str, limits: httpx.Limits) -> httpx.AsyncClient:
    client = httpx.AsyncClient(
        base_url=base_url,
        limits=limits,
        timeout=httpx.Timeout(30.0),
        trust_env=False,
    )
    login_resp = await client.post(
        "/api/v1/auth/login",
        json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD},
    )
    if login_resp.status_code != 200:
        await client.aclose()
        raise RuntimeError(
            f"Failed admin login: HTTP {login_resp.status_code} {login_resp.text}"
        )
    return client


async def _execute_op(
    op_index: int,
    org_a: TenantContext,
    org_b: TenantContext,
    admin_client: httpx.AsyncClient,
    stats: StressStats,
) -> None:
    # Mix operations across Org A, Org B, and Admin
    tenant = org_a if op_index % 2 == 0 else org_b
    op_kind = op_index % 11

    t0 = time.perf_counter()
    try:
        if op_kind in (0, 1):
            resp = await tenant.client.get("/api/v1/portal/overview")
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            _record_status(resp.status_code, elapsed_ms, stats)
            if resp.status_code == 200:
                data = resp.json()
                if data.get("organizationName") != tenant.expected_org_name:
                    stats.cross_tenant_leaks += 1

        elif op_kind in (2, 3):
            resp = await tenant.client.get("/api/v1/portal/dialogs")
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            _record_status(resp.status_code, elapsed_ms, stats)
            if resp.status_code == 200:
                dialogs = resp.json()
                if not isinstance(dialogs, list):
                    stats.unexpected_errors += 1
                else:
                    for dlg in dialogs:
                        if dlg.get("profileId") != tenant.expected_profile_id:
                            stats.cross_tenant_leaks += 1
                            break

        elif op_kind in (4, 5):
            resp = await tenant.client.get("/api/v1/portal/cases")
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            _record_status(resp.status_code, elapsed_ms, stats)
            if resp.status_code == 200:
                cases = resp.json()
                if not isinstance(cases, list):
                    stats.unexpected_errors += 1
                else:
                    for case in cases:
                        if case.get("profileId") != tenant.expected_profile_id:
                            stats.cross_tenant_leaks += 1
                            break

        elif op_kind in (6, 7):
            resp = await tenant.client.post("/api/v1/portal/sandbox", json=SANDBOX_PII_PAYLOAD)
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            _record_status(resp.status_code, elapsed_ms, stats)
            if resp.status_code == 200:
                sb = resp.json()
                redacted = str(sb.get("redactedInput", ""))
                if (
                    "[PERSON_1]" not in redacted
                    or "[PHONE_1]" not in redacted
                    or "[EMAIL_1]" not in redacted
                    or "[INN_1]" not in redacted
                    or "Иванов" in redacted
                ):
                    stats.unexpected_errors += 1

        elif op_kind in (8, 9):
            if tenant.first_dialog_id and tenant.first_message_id:
                resp = await tenant.client.post(
                    "/api/v1/portal/feedback",
                    json={
                        "dialogId": tenant.first_dialog_id,
                        "messageId": tenant.first_message_id,
                        "issueType": "other",
                        "comment": f"Stress test feedback #{op_index}",
                    },
                )
                elapsed_ms = (time.perf_counter() - t0) * 1000.0
                _record_status(resp.status_code, elapsed_ms, stats)
            else:
                resp = await tenant.client.get("/api/v1/portal/overview")
                elapsed_ms = (time.perf_counter() - t0) * 1000.0
                _record_status(resp.status_code, elapsed_ms, stats)

        else:
            resp = await admin_client.get("/api/v1/ops/organizations")
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            _record_status(resp.status_code, elapsed_ms, stats)
            if resp.status_code == 200 and not isinstance(resp.json(), list):
                stats.unexpected_errors += 1

    except Exception:
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        stats.total_requests += 1
        stats.unexpected_errors += 1
        stats.latencies_ms.append(elapsed_ms)


def _record_status(status_code: int, elapsed_ms: float, stats: StressStats) -> None:
    stats.total_requests += 1
    stats.latencies_ms.append(elapsed_ms)
    if status_code in (200, 201):
        stats.ok_200 += 1
    elif 500 <= status_code < 600:
        stats.errors_5xx += 1
    else:
        stats.unexpected_errors += 1


async def _run_bruteforce_burst(base_url: str, stats: StressStats) -> None:
    async with httpx.AsyncClient(base_url=base_url, timeout=httpx.Timeout(30.0), trust_env=False) as bf_client:
        async def _attempt(idx: int) -> None:
            try:
                resp = await bf_client.post(
                    "/api/v1/auth/login",
                    json={"email": "stress-bf@vector-supply.ru", "password": f"bad-pass-{idx}"},
                )
                if resp.status_code == 429:
                    stats.bf_429_count += 1
                elif 500 <= resp.status_code < 600:
                    stats.errors_5xx += 1
                elif resp.status_code != 401:
                    stats.unexpected_errors += 1
            except Exception:
                stats.unexpected_errors += 1

        await asyncio.gather(*[_attempt(i) for i in range(12)])


async def run_stress_test(base_url: str, concurrency: int, total_requests: int) -> int:
    limits = httpx.Limits(
        max_connections=max(100, concurrency * 2),
        max_keepalive_connections=max(40, concurrency),
    )
    org_a: TenantContext | None = None
    org_b: TenantContext | None = None
    admin_client: httpx.AsyncClient | None = None

    try:
        org_a = await _authenticate_tenant(
            base_url, "Org A", ORG_A_EMAIL, CLIENT_PASSWORD, ORG_A_EXPECTED_NAME, limits
        )
        org_b = await _authenticate_tenant(
            base_url, "Org B", ORG_B_EMAIL, CLIENT_PASSWORD, ORG_B_EXPECTED_NAME, limits
        )
        admin_client = await _authenticate_admin(base_url, limits)

        stats = StressStats()
        queue: asyncio.Queue[int] = asyncio.Queue()
        for idx in range(total_requests):
            queue.put_nowait(idx)

        start = time.perf_counter()

        async def _worker() -> None:
            while True:
                try:
                    op_idx = queue.get_nowait()
                except asyncio.QueueEmpty:
                    return
                try:
                    await _execute_op(op_idx, org_a, org_b, admin_client, stats)
                finally:
                    queue.task_done()

        workers = [asyncio.create_task(_worker()) for _ in range(concurrency)]
        await asyncio.gather(*workers)
        elapsed_sec = max(time.perf_counter() - start, 1e-6)

        await _run_bruteforce_burst(base_url, stats)

        sorted_lat = sorted(stats.latencies_ms)
        p50 = _percentile(sorted_lat, 50.0)
        p95 = _percentile(sorted_lat, 95.0)
        p99 = _percentile(sorted_lat, 99.0)
        rps = stats.total_requests / elapsed_sec

        rows = [
            ("Total Requests", f"{stats.total_requests}"),
            ("Elapsed Sec", f"{elapsed_sec:.2f}"),
            ("Throughput (RPS)", f"{rps:.2f}"),
            ("HTTP 200 OK", f"{stats.ok_200}"),
            ("5xx Errors", f"{stats.errors_5xx}"),
            ("Unexpected Errors", f"{stats.unexpected_errors}"),
            ("Cross-Tenant RLS Leaks", f"{stats.cross_tenant_leaks}"),
            ("Latency p50 (ms)", f"{p50:.2f}"),
            ("Latency p95 (ms)", f"{p95:.2f}"),
            ("Latency p99 (ms)", f"{p99:.2f}"),
            ("Brute-Force 429 Count", f"{stats.bf_429_count}"),
        ]

        print("\n=== Suntra Stress & RLS Concurrency Report ===")
        print(f"{'Metric':<26} | {'Value':>14}")
        print("-" * 43)
        for metric, val in rows:
            print(f"{metric:<26} | {val:>14}")
        print("-" * 43)

        passed = (
            stats.errors_5xx == 0
            and stats.cross_tenant_leaks == 0
            and stats.unexpected_errors == 0
            and stats.bf_429_count >= 1
        )
        print(f"Result: {'PASS' if passed else 'FAIL'}\n")
        return 0 if passed else 1
    finally:
        if org_a is not None:
            await org_a.client.aclose()
        if org_b is not None:
            await org_b.client.aclose()
        if admin_client is not None:
            await admin_client.aclose()


def _parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Suntra Phase 2 async API & RLS stress test")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000", help="Target FastAPI base URL")
    parser.add_argument("--concurrency", type=int, default=40, help="Number of concurrent workers")
    parser.add_argument("--requests", type=int, default=600, help="Total requests to execute")
    return parser.parse_args(argv)


def main() -> int:
    args = _parse_args()
    concurrency = max(1, args.concurrency)
    total_requests = max(1, args.requests)
    return asyncio.run(run_stress_test(args.base_url.rstrip("/"), concurrency, total_requests))


if __name__ == "__main__":
    sys.exit(main())
