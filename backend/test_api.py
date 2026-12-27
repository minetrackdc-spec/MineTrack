"""Tests de l'API sur une base SQLite temporaire : python backend/test_api.py

Chaque test couvre un défaut réel (dates, doublons, compteurs, montants, saisies refusées).
"""
import os
import secrets
import tempfile
import unittest
import uuid
from datetime import datetime, timedelta, timezone

_tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ.pop("DATABASE_URL", None)
os.environ["MINETRACK_DB_PATH"] = os.path.join(_tmp.name, "test.db")
os.environ["JWT_SECRET"] = secrets.token_hex(32)

import bcrypt  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import auth_utils  # noqa: E402
import database  # noqa: E402
import server  # noqa: E402

TODAY = datetime.now(timezone(timedelta(hours=2))).date()
DAY = TODAY.isoformat()


class ApiTest(unittest.IsolatedAsyncioTestCase):
    """Un client connecté par rôle ; les données s'accumulent, on compare donc avant/après."""

    @classmethod
    def setUpClass(cls):
        cls.lifespan = TestClient(server.app)
        cls.lifespan.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.lifespan.__exit__(None, None, None)

    async def asyncSetUp(self):
        async with database.connect() as db:
            for role in ("admin", "supervisor", "operator", "logistique", "support", "management", "geologist"):
                await db.execute(
                    "INSERT INTO users (id, email, password, name, role, status) VALUES (?,?,?,?,?,'active') ON CONFLICT DO NOTHING",
                    (f"u-{role}", f"{role}@test.local", "x", role, role),
                )
            await db.commit()

    def as_(self, role):
        token = auth_utils.create_access_token({"sub": f"u-{role}", "email": f"{role}@test.local", "role": role, "name": role})
        return TestClient(server.app, headers={"Authorization": f"Bearer {token}"})

    def ok(self, response):
        self.assertLess(response.status_code, 300, response.text)
        return response.json()

    def production(self, **extra):
        return {"peg_id": "P1", "date": DAY, "material_type": "minerai", "volume_m3": 1, "tonnage": 10, **extra}

    def test_replayed_request_is_recorded_once(self):
        operator, key = self.as_("operator"), str(uuid.uuid4())
        count = lambda: len(self.ok(operator.get("/api/production", params={"date_from": DAY, "date_to": DAY})))  # noqa: E731
        before = count()
        for _ in range(2):
            self.ok(operator.post("/api/production", json=self.production(), headers={"Idempotency-Key": key}))
        self.assertEqual(count(), before + 1)

    def test_replayed_layout_does_not_add_meters_twice(self):
        admin, key = self.as_("admin"), str(uuid.uuid4())
        site = self.ok(admin.post("/api/sites", json={"name": f"Site {key}"}))
        plan = self.ok(admin.post("/api/monthly-plans", json={
            "site_id": site["id"], "period": DAY[:7], "level": "1", "face": "A", "planned_meters": 15}))
        layout = {"plan_id": plan["id"], "meters": 10, "layout_date": DAY}
        for _ in range(2):
            result = self.ok(admin.post("/api/layouts", json=layout, headers={"Idempotency-Key": key}))
            self.assertEqual((result["done_meters"], result["over_plan"]), (10, False))

    def test_field_incident_is_counted_until_closed(self):
        supervisor = self.as_("supervisor")
        stats = lambda: self.ok(supervisor.get("/api/dashboard/stats"))["safety"]  # noqa: E731
        summary = lambda: self.ok(supervisor.get("/api/reports/summary"))["safety_summary"]  # noqa: E731
        opened, total = stats(), summary()["total_incidents"]
        self.ok(self.as_("operator").post("/api/incidents", json={
            "title": "Chute de bloc", "description": "d", "severity": "critical", "location": "Front A", "date": DAY}))
        self.assertEqual(stats()["open_incidents"], opened["open_incidents"] + 1)
        self.assertEqual(stats()["critical"], opened["critical"] + 1)
        self.assertEqual(summary()["total_incidents"], total + 1)

        alert = self.ok(supervisor.get("/api/supervisor/alerts"))["incidents"][0]
        self.ok(supervisor.put(f"/api/incidents/{alert['_id']}", json={"status": "closed"}))
        self.assertEqual(stats(), opened)
        self.assertNotIn(alert["_id"], [i["_id"] for i in self.ok(supervisor.get("/api/supervisor/alerts"))["incidents"]])

    def test_every_open_incident_reaches_the_supervisor(self):
        self.ok(self.as_("support").post("/api/incidents", json={
            "title": "Fuite légère", "description": "d", "severity": "medium", "location": "Atelier", "date": DAY}))
        titles = [i["title"] for i in self.ok(self.as_("supervisor").get("/api/supervisor/alerts"))["incidents"]]
        self.assertIn("Fuite légère", titles)

    def test_dollar_expense_counts_without_converted_amount(self):
        admin = self.as_("admin")
        total = lambda: self.ok(admin.get("/api/dashboard/stats"))["financial"]["total_cost_usd"]  # noqa: E731
        before = total()
        expense = {"record_id": "F1", "date": DAY, "category": "fuel", "description": "d", "amount": 100}
        self.ok(admin.post("/api/financial", json={**expense, "currency": "USD"}))
        self.ok(admin.post("/api/financial", json={**expense, "currency": "CDF"}))  # non convertie : signalée par l'ERP
        self.assertEqual(total(), before + 100)

    def test_impossible_values_are_refused(self):
        operator = self.as_("operator")
        for bad in ({"tonnage": -5}, {"volume_m3": -1}, {"date": "hier"}):
            self.assertEqual(operator.post("/api/production", json=self.production(**bad)).status_code, 422, bad)
        stock = {"site_id": "s", "report_date": DAY, "shift": "day", "category": "explosifs", "material": "Anfo"}
        self.assertEqual(self.as_("logistique").post("/api/stock-entries", json={**stock, "consumption": -1}).status_code, 422)

    def test_refusal_is_a_readable_sentence(self):
        # Les écrans affichent « detail » tel quel : une liste d'objets ferait planter React.
        answer = self.as_("operator").post("/api/production", json=self.production(tonnage=-5))
        self.assertEqual(answer.json()["detail"], "Valeur invalide ou manquante : tonnage")

    def test_night_tonnage_belongs_to_the_mine_day(self):
        self.ok(self.as_("operator").post("/api/production", json=self.production(tonnage=7)))
        stats = self.ok(self.as_("management").get("/api/dashboard/stats"))
        self.assertGreaterEqual(stats["production"]["today_tonnage"], 7)

    async def test_period_is_not_cut_at_200_records(self):
        operator = self.as_("operator")
        old = (TODAY - timedelta(days=400)).isoformat()
        async with database.connect() as db:
            for i in range(205):
                await db.execute("INSERT INTO production (id, date, tonnage) VALUES (?,?,1)", (f"old-{i}", old))
            await db.commit()
        rows = self.ok(operator.get("/api/production", params={"date_from": old, "date_to": old}))
        self.assertEqual(sum(r["tonnage"] for r in rows), 205)

    def test_unknown_records_are_reported(self):
        admin = self.as_("admin")
        self.assertEqual(admin.put("/api/pegs/inconnu", json={"status": "completed"}).status_code, 404)
        self.assertEqual(admin.delete("/api/sites/inconnu").status_code, 404)
        self.assertEqual(admin.delete("/api/agents/inconnu").status_code, 404)

    def test_roles_are_enforced(self):
        peg = {"peg_id": "P9", "zone": "Z"}
        self.assertEqual(self.as_("operator").post("/api/pegs", json=peg).status_code, 403)
        self.ok(self.as_("supervisor").post("/api/pegs", json=peg))
        self.assertEqual(self.as_("operator").get("/api/financial").status_code, 403)
        self.assertEqual(TestClient(server.app).get("/api/pegs").status_code, 401)

    async def test_shift_change_is_not_blocked_but_guessing_is(self):
        fast_hash = bcrypt.hashpw(b"secret", bcrypt.gensalt(4)).decode()
        async with database.connect() as db:
            await db.execute("UPDATE users SET password=? WHERE id='u-operator'", (fast_hash,))
            await db.commit()
        client = TestClient(server.app)

        def login(password):
            return client.post("/api/auth/login", json={"email": "operator@test.local", "password": password}).status_code

        # Toute la mine passe par la même adresse IP : plus de 60 connexions réussies d'affilée.
        self.assertEqual({login("secret") for _ in range(65)}, {200})
        self.assertEqual([login("faux") for _ in range(11)], [401] * 10 + [429])


if __name__ == "__main__":
    unittest.main()
