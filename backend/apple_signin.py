import secrets

import jwt


ISSUER = "https://appleid.apple.com"
AUDIENCE = "com.minetrackdc.minetrack"
COOKIE = "mt_apple_challenge"
KEYS = jwt.PyJWKClient(f"{ISSUER}/auth/keys", timeout=6)


def verified_subject(token, nonce):
    key = KEYS.get_signing_key_from_jwt(token)
    claims = jwt.decode(
        token, key.key, algorithms=["RS256"], audience=AUDIENCE, issuer=ISSUER,
        options={"require": ["exp", "iat", "sub", "nonce"]},
    )
    presented = claims["nonce"]
    if not isinstance(presented, str) or not presented.isascii() or not secrets.compare_digest(presented, nonce):
        raise jwt.InvalidTokenError("Invalid nonce")
    return claims["sub"]
