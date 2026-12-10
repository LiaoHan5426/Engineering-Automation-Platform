"""Control Plane API Gateway: Auth/Validation, SSE Stream, and Channel A Proxy."""
from __future__ import annotations

import json
from typing import Any

import httpx
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse, Response, StreamingResponse
from starlette.routing import Route

from .contracts_gen import (
    DevicePermissionTier,
    EngineState,
    RpcCancelRequest,
    WorkspaceBinding,
)
from .domain import DomainStore
from .engine_host import EngineSupervisor


def create_app(
    supervisor: EngineSupervisor | None = None,
    domain: DomainStore | None = None,
) -> Starlette:
    sup = supervisor or EngineSupervisor()
    dom = domain or DomainStore()

    async def healthz(_request: Request) -> JSONResponse:
        return JSONResponse({"status": "ok", "engines": len(sup.list_status())})

    async def list_engines(_request: Request) -> JSONResponse:
        return JSONResponse({"engines": [e.model_dump() for e in sup.list_status()]})

    async def transition_engine(request: Request) -> JSONResponse:
        engine_id = request.path_params["engine_id"]
        body = await request.json()
        try:
            target = EngineState(body["state"])
            eng = sup.transition(engine_id, target, pid=body.get("pid"))
        except KeyError as exc:
            return JSONResponse({"error": str(exc)}, status_code=404)
        except (ValueError, KeyError) as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)
        return JSONResponse({"engineId": eng.engine_id, "state": eng.state.value, "pid": eng.pid})

    async def register_device(request: Request) -> JSONResponse:
        body = await request.json()
        tier = DevicePermissionTier(body.get("tier", DevicePermissionTier.READ_ONLY.value))
        rec = dom.register_device(
            device_id=body["deviceId"],
            tenant_id=body["tenantId"],
            tier=tier,
            allowed_roots=body.get("allowedRoots"),
        )
        return JSONResponse({"deviceId": rec.device_id, "tier": rec.tier.value, "revoked": rec.revoked})

    async def revoke_device(request: Request) -> JSONResponse:
        device_id = request.path_params["device_id"]
        try:
            dom.revoke_device(device_id)
        except KeyError as exc:
            return JSONResponse({"error": str(exc)}, status_code=404)
        return JSONResponse({"deviceId": device_id, "revoked": True})

    async def bind_workspace(request: Request) -> JSONResponse:
        body = await request.json()
        try:
            binding = WorkspaceBinding(**body)
            saved = dom.bind_workspace(binding)
        except PermissionError as exc:
            return JSONResponse({"error": str(exc)}, status_code=403)
        except (ValueError, TypeError) as exc:
            return JSONResponse({"error": str(exc)}, status_code=400)
        return JSONResponse(saved.model_dump())

    async def list_workspaces(_request: Request) -> JSONResponse:
        return JSONResponse({"workspaces": [w.model_dump() for w in dom.workspaces.values()]})

    async def start_handoff(request: Request) -> JSONResponse:
        body = await request.json()
        try:
            rec = dom.start_handoff(
                workspace_id=body["workspaceId"],
                artifact=body.get("artifact", {}),
                idempotency_key=body["idempotencyKey"],
            )
        except KeyError as exc:
            return JSONResponse({"error": str(exc)}, status_code=404)
        return JSONResponse(rec.model_dump())

    async def commit_handoff(request: Request) -> JSONResponse:
        handoff_id = request.path_params["handoff_id"]
        body = await request.json() if await request.body() else {}
        try:
            rec = dom.commit_handoff(handoff_id, session_id=body.get("sessionId"))
        except KeyError as exc:
            return JSONResponse({"error": str(exc)}, status_code=404)
        except ValueError as exc:
            return JSONResponse({"error": str(exc)}, status_code=409)
        return JSONResponse(rec.model_dump())

    async def cancel_rpc(request: Request) -> JSONResponse:
        body = await request.json()
        req = RpcCancelRequest(**body)
        return JSONResponse({"accepted": True, "requestId": req.requestId, "kind": req.kind.value})

    async def event_stream(request: Request) -> StreamingResponse:
        since = int(request.query_params.get("since_sequence", "0"))
        session_id = request.query_params.get("session_id")
        events = dom.events_since(since_sequence=since, session_id=session_id)

        async def _gen():
            for ev in events:
                yield f"id: {ev.sequence}\nevent: {ev.category.value}\ndata: {json.dumps(ev.model_dump())}\n\n"

        return StreamingResponse(_gen(), media_type="text/event-stream")

    async def proxy_channel_a(request: Request) -> Response:
        origin = sup.get_channel_a_origin()
        if not origin:
            return JSONResponse({"error": "No READY Channel A dsh web host registered"}, status_code=503)
        target_url = f"{origin.rstrip('/')}{request.url.path}"
        if request.url.query:
            target_url = f"{target_url}?{request.url.query}"
        headers = {k: v for k, v in request.headers.items() if k.lower() not in ("host", "content-length")}
        body = await request.body()
        async with httpx.AsyncClient() as client:
            upstream = await client.request(
                method=request.method,
                url=target_url,
                headers=headers,
                content=body,
                timeout=30.0,
            )
        resp_headers = {
            k: v for k, v in upstream.headers.items() if k.lower() not in ("transfer-encoding", "content-encoding")
        }
        return Response(content=upstream.content, status_code=upstream.status_code, headers=resp_headers)

    routes = [
        Route("/healthz", healthz, methods=["GET"]),
        Route("/api/control/engines", list_engines, methods=["GET"]),
        Route("/api/control/engines/{engine_id}/transition", transition_engine, methods=["POST"]),
        Route("/api/control/devices", register_device, methods=["POST"]),
        Route("/api/control/devices/{device_id}/revoke", revoke_device, methods=["POST"]),
        Route("/api/control/workspaces", bind_workspace, methods=["POST"]),
        Route("/api/control/workspaces", list_workspaces, methods=["GET"]),
        Route("/api/control/handoff/start", start_handoff, methods=["POST"]),
        Route("/api/control/handoff/{handoff_id}/commit", commit_handoff, methods=["POST"]),
        Route("/api/control/rpc/cancel", cancel_rpc, methods=["POST"]),
        Route("/api/control/events/stream", event_stream, methods=["GET"]),
        Route("/__dsh_dev_index__", proxy_channel_a, methods=["GET", "HEAD"]),
        Route("/plugins/{path:path}", proxy_channel_a, methods=["GET", "HEAD"]),
        Route("/api/{path:path}", proxy_channel_a, methods=["GET", "POST", "PUT", "DELETE", "PATCH"]),
    ]

    app = Starlette(routes=routes)
    app.state.supervisor = sup
    app.state.domain = dom
    return app
