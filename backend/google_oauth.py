import base64
import hashlib
import json
import os
import secrets
from urllib.parse import urlencode
from urllib.request import Request, urlopen


CALLBACK = "https://project-encua.vercel.app/api/auth/oauth/google/callback"


def configured():
    return bool(os.getenv("GOOGLE_CLIENT_ID") and os.getenv("GOOGLE_CLIENT_SECRET"))


def authorization():
    state = secrets.token_urlsafe(24)
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    params = {
        "client_id": os.environ["GOOGLE_CLIENT_ID"],
        "redirect_uri": CALLBACK,
        "response_type": "code",
        "scope": "openid email",
        "state": state,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "prompt": "select_account",
    }
    return f"https://accounts.google.com/o/oauth2/v2/auth?{urlencode(params)}", f"{state}.{verifier}"


def verified_email(code, verifier):
    body = urlencode({
        "grant_type": "authorization_code",
        "code": code,
        "client_id": os.environ["GOOGLE_CLIENT_ID"],
        "client_secret": os.environ["GOOGLE_CLIENT_SECRET"],
        "redirect_uri": CALLBACK,
        "code_verifier": verifier,
    }).encode()
    request = Request("https://oauth2.googleapis.com/token", data=body)
    with urlopen(request, timeout=8) as response:
        token = json.load(response)["access_token"]

    request = Request("https://openidconnect.googleapis.com/v1/userinfo", headers={"Authorization": f"Bearer {token}"})
    with urlopen(request, timeout=8) as response:
        profile = json.load(response)
    email = (profile.get("email") or "").strip().lower()
    domain = email.rpartition("@")[2]
    if not profile.get("sub") or profile.get("email_verified") is not True:
        return None
    if domain == "gmail.com" or (domain and profile.get("hd") == domain):
        return email
    return None
