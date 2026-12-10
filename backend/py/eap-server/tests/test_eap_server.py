"""Unit and integration tests for eap_server (Stage 2)."""
from __future__ import annotations

from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import sys
import threading
import unittest

from starlette.testclient import TestClient

SERVER_ROOT = Path(__file__).resolve().parents[1]
if str(SERVER_ROOT) not in sys.path:
    sys.path.insert(0, str(SERVER_ROOT))

from eap_server.contracts_gen import EngineState, EventCategory
from eap_server.domain import DomainStore
from eap_server.engine_host import EngineSupervisor
from eap_server.gateway import create_app


class _MockHostHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:  # noqa: N802
        if self.path == "/__dsh_dev_index__":
            body = b'<html><head><script>globalThis["__DSH_BOOT__"]={}</script></head><body></body></html>'
            self.send_response(200)
            self.send_header("content-type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(body)
            return
        if self.path.startswith("/api/hello"):
            self.send_response(200)
            self.send_header("content-type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"from":"dsh-web-host"}')
            return
        self.send_response(404)
        self.end_headers()

    def log_message(self, format: str, *args: object) -> None:
        return


class TestEapServer(unittest.TestCase):
    def test_engine_requires_explicit_dsh_home(self) -> None:
        sup = EngineSupervisor()
        with self.assertRaises(ValueError):
            sup.register_engine("eng-1", "")
        with self.assertRaises(ValueError):
            sup.register_engine("eng-1", "   ")

    def test_engine_lifecycle_and_session_routing(self) -> None:
        sup = EngineSupervisor()
        sup.register_engine("eng-1", "/tmp/dsh-home-1", channel="channel_a_web_host", origin_url="http://127.0.0.1:9999")
        with self.assertRaises(ValueError):
            sup.bind_session("sess-1", "eng-1")  # still STOPPED

        sup.transition("eng-1", EngineState.STARTING)
        sup.transition("eng-1", EngineState.READY, pid=12345)
        sup.bind_session("sess-1", "eng-1")
        resolved = sup.resolve_session_engine("sess-1")
        self.assertIsNotNone(resolved)
        self.assertEqual(resolved.engine_id, "eng-1")
        self.assertEqual(sup.list_status()[0].activeSessions, 1)

        with self.assertRaises(ValueError):
            sup.transition("eng-1", EngineState.STOPPED)  # must drain or crash first

        sup.transition("eng-1", EngineState.CRASHED)
        sup.transition("eng-1", EngineState.RECOVERING)
        sup.transition("eng-1", EngineState.READY, pid=12346)
        self.assertEqual(sup.list_status()[0].pid, 12346)

    def test_device_revocation_and_handoff_idempotency(self) -> None:
        sup = EngineSupervisor()
        dom = DomainStore()
        client = TestClient(create_app(sup, dom))

        # Register device and bind device_local workspace
        r = client.post("/api/control/devices", json={"deviceId": "dev-1", "tenantId": "t-1", "tier": "workspace_write"})
        self.assertEqual(r.status_code, 200)

        r = client.post("/api/control/workspaces", json={
            "workspaceId": "ws-1",
            "tenantId": "t-1",
            "environment": "device_local",
            "deviceId": "dev-1",
            "rootPath": "C:/Projects/demo",
        })
        self.assertEqual(r.status_code, 200)

        # Revoke device -> subsequent binding must fail with 403
        r = client.post("/api/control/devices/dev-1/revoke")
        self.assertEqual(r.status_code, 200)
        r = client.post("/api/control/workspaces", json={
            "workspaceId": "ws-2",
            "tenantId": "t-1",
            "environment": "device_local",
            "deviceId": "dev-1",
            "rootPath": "C:/Projects/demo2",
        })
        self.assertEqual(r.status_code, 403)

        # Handoff start idempotency & commit
        h1 = client.post("/api/control/handoff/start", json={
            "workspaceId": "ws-1",
            "idempotencyKey": "idem-1",
            "artifact": {"title": "Login Page"},
        })
        h2 = client.post("/api/control/handoff/start", json={
            "workspaceId": "ws-1",
            "idempotencyKey": "idem-1",
            "artifact": {"title": "Login Page"},
        })
        self.assertEqual(h1.json()["handoffId"], h2.json()["handoffId"])

        committed = client.post(f"/api/control/handoff/{h1.json()['handoffId']}/commit", json={"sessionId": "sess-99"})
        self.assertEqual(committed.status_code, 200)
        self.assertEqual(committed.json()["state"], "SESSION_CREATED")

    def test_event_stream_resume_and_channel_a_proxy(self) -> None:
        server = HTTPServer(("127.0.0.1", 0), _MockHostHandler)
        port = server.server_address[1]
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            sup = EngineSupervisor()
            sup.register_engine("eng-a", "/tmp/dsh-a", channel="channel_a_web_host", origin_url=f"http://127.0.0.1:{port}")
            sup.transition("eng-a", EngineState.STARTING)
            sup.transition("eng-a", EngineState.READY, pid=111)

            dom = DomainStore()
            ev1 = dom.append_event("ev-1", EventCategory.SESSION_PERSISTED, "sess-1", {"msg": "a"})
            ev1_dup = dom.append_event("ev-1", EventCategory.SESSION_PERSISTED, "sess-1", {"msg": "a"})
            self.assertEqual(ev1.sequence, ev1_dup.sequence)
            dom.append_event("ev-2", EventCategory.APPROVAL, "sess-1", {"tool": "shell"})

            client = TestClient(create_app(sup, dom))
            # Channel A reverse proxy
            boot_res = client.get("/__dsh_dev_index__")
            self.assertEqual(boot_res.status_code, 200)
            self.assertIn("__DSH_BOOT__", boot_res.text)

            api_res = client.get("/api/hello")
            self.assertEqual(api_res.status_code, 200)
            self.assertEqual(api_res.json(), {"from": "dsh-web-host"})

            # SSE resume since sequence 1 -> only sequence 2
            sse = client.get("/api/control/events/stream?since_sequence=1&session_id=sess-1")
            self.assertEqual(sse.status_code, 200)
            self.assertIn("id: 2", sse.text)
            self.assertNotIn("id: 1", sse.text)
        finally:
            server.shutdown()
            server.server_close()


if __name__ == "__main__":
    unittest.main()
