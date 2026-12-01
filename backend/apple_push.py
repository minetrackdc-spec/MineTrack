import asyncio
import logging
import os
import time

import jwt

import database


logger = logging.getLogger(__name__)
TOPIC = "com.minetrackdc.minetrack"
MESSAGES = {"incidents": "Un incident a été signalé.", "equipment-pannes": "Une panne a été signalée."}


def configured():
    return all(os.getenv(name, "").strip() for name in ("APNS_TEAM_ID", "APNS_KEY_ID", "APNS_PRIVATE_KEY"))


async def notify_managers(event, actor_id):
    if not configured():
        return
    try:
        async with asyncio.timeout(8):
            await _send(event, actor_id)
    except Exception:
        logger.warning("Unable to deliver a MineTrack push notification", exc_info=False)


async def _send(event, actor_id):
    import httpx

    async with database.connect() as db:
        async with db.execute(
            "SELECT d.token FROM ios_push_devices d JOIN users u ON u.id=d.user_id "
            "WHERE u.role IN ('admin','supervisor') AND COALESCE(u.status,'active')='active' AND u.id<>?",
            (actor_id,),
        ) as cursor:
            tokens = [row[0] for row in await cursor.fetchall()]
    if not tokens:
        return
    bearer = jwt.encode(
        {"iss": os.environ["APNS_TEAM_ID"], "iat": int(time.time())},
        os.environ["APNS_PRIVATE_KEY"].strip().replace("\\n", "\n"),
        algorithm="ES256",
        headers={"kid": os.environ["APNS_KEY_ID"]},
    )
    headers = {"authorization": f"bearer {bearer}", "apns-topic": TOPIC, "apns-push-type": "alert"}
    payload = {"aps": {"alert": {"title": "MineTrack", "body": MESSAGES[event]}, "sound": "default"}}
    async with httpx.AsyncClient(http2=True, timeout=5, headers=headers, limits=httpx.Limits(max_connections=10)) as client:
        async def send(token):
            try:
                result = await client.post(f"https://api.push.apple.com/3/device/{token}", json=payload)
                return token if result.status_code == 410 else None
            except httpx.HTTPError:
                return None

        invalid = [token for token in await asyncio.gather(*(send(token) for token in tokens)) if token]
    if invalid:
        async with database.connect() as db:
            for token in invalid:
                await db.execute("DELETE FROM ios_push_devices WHERE token=?", (token,))
            await db.commit()
