"""Genera de una vez los audios de las lecciones con Kokoro, para que la app los use sin internet.

Entrada: un archivo .jsonl con una línea por audio:
    {"id": "a1-u1-s1-dialogo-01", "text": "Hi! My name is Ana.", "voice": "af_heart", "speed": 0.9}
("voice" y "speed" son opcionales.)

Uso (con el perfil de voz de docker compose encendido):
    python -m scripts.generar_audios lecciones.jsonl salida/ --url http://localhost:8880/v1/audio/speech

Los audios que ya existen no se vuelven a generar, así que se puede correr varias veces.
"""

import argparse
import json
import re
import sys
from pathlib import Path

import httpx

_SAFE_ID = re.compile(r"^[A-Za-z0-9._-]{1,120}$")


def generate(items: list[dict], out_dir: Path, url: str, voice: str, speed: float, fmt: str, client: httpx.Client) -> tuple[int, int]:
    out_dir.mkdir(parents=True, exist_ok=True)
    made = skipped = 0
    for item in items:
        audio_id = str(item.get("id", ""))
        if not _SAFE_ID.match(audio_id):
            raise ValueError(f"Id inválido (solo letras, números, punto, guion y guion bajo): {audio_id!r}")
        target = out_dir / f"{audio_id}.{fmt}"
        if target.exists():
            skipped += 1
            continue
        res = client.post(
            url,
            json={
                "model": "kokoro",
                "input": item["text"],
                "voice": item.get("voice") or voice,
                "speed": float(item.get("speed") or speed),
                "response_format": fmt,
            },
            timeout=120,
        )
        res.raise_for_status()
        target.write_bytes(res.content)
        made += 1
        print(f"  {target.name}")
    return made, skipped


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("entrada", type=Path)
    parser.add_argument("salida", type=Path)
    parser.add_argument("--url", default="http://localhost:8880/v1/audio/speech")
    parser.add_argument("--voz", default="af_heart")
    parser.add_argument("--velocidad", type=float, default=1.0)
    parser.add_argument("--formato", default="mp3", choices=["mp3", "wav", "opus"])
    args = parser.parse_args()

    items = [json.loads(line) for line in args.entrada.read_text(encoding="utf-8").splitlines() if line.strip()]
    with httpx.Client() as client:
        try:
            made, skipped = generate(items, args.salida, args.url, args.voz, args.velocidad, args.formato, client)
        except httpx.HTTPError as exc:
            sys.exit(f"Kokoro no respondió: {exc}")
    print(f"Listo: {made} nuevos, {skipped} ya existían.")


if __name__ == "__main__":
    main()
