import time

import httpx
from fastapi import Depends, Header, HTTPException

from .config import Settings, get_settings

# token -> (user_id, vence)
_cache: dict[str, tuple[str, float]] = {}
_TTL = 120.0


async def current_user(
    authorization: str = Header(default=""),
    settings: Settings = Depends(get_settings),
) -> str:
    """Valida el token de PocketBase del alumno y devuelve su id."""
    token = authorization.removeprefix("Bearer ").strip()
    if not token:
        raise HTTPException(401, "Falta la sesión.")

    hit = _cache.get(token)
    if hit and hit[1] > time.monotonic():
        return hit[0]

    async with httpx.AsyncClient(timeout=10) as client:
        try:
            res = await client.post(
                f"{settings.pb_url}/api/collections/users/auth-refresh",
                headers={"Authorization": token},
            )
        except httpx.HTTPError as exc:
            raise HTTPException(503, "No se pudo validar la sesión.") from exc
    if res.status_code != 200:
        raise HTTPException(401, "Sesión inválida o vencida.")

    user_id = res.json()["record"]["id"]
    _cache[token] = (user_id, time.monotonic() + _TTL)
    return user_id
