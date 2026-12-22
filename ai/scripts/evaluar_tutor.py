"""Mide la velocidad y la calidad del tutor con un modelo real.

Uso (desde la carpeta ai/, con Ollama corriendo):

    python -m scripts.evaluar_tutor                       # modelo de .env (LLM_MODEL)
    python -m scripts.evaluar_tutor --modelo qwen3:8b
    python -m scripts.evaluar_tutor --url https://api.groq.com/openai/v1 --modelo openai/gpt-oss-20b --clave $GROQ_KEY

Escribe un informe en eval/resultados/<modelo>-<fecha>.md con:
- segundos por respuesta (mediana y peor caso),
- si la respuesta vino en JSON válido,
- si las correcciones usan la etiqueta esperada de la lista cerrada,
- falsas alarmas en frases correctas,
- cobertura de vocabulario en un texto generado.
No necesita PocketBase ni la app.
"""

import argparse
import asyncio
import json
import statistics
import time
from datetime import date
from pathlib import Path

from app import prompts, vocab
from app.config import Settings
from app.llm import LLMClient, LLMUnavailable, parse_json_loose
from app.taxonomy import normalize_tag

ROOT = Path(__file__).resolve().parent.parent
CASES = ROOT / "eval" / "casos.jsonl"
OUT = ROOT / "eval" / "resultados"


def load_cases() -> list[dict]:
    return [json.loads(line) for line in CASES.read_text(encoding="utf-8").splitlines() if line.strip()]


async def run_case(llm: LLMClient, case: dict) -> dict:
    system = prompts.tutor_system(case["level"], None)
    messages = [{"role": "system", "content": system}, {"role": "user", "content": case["text"]}]
    started = time.monotonic()
    try:
        raw = await llm.chat(messages, json_mode=True)
    except LLMUnavailable as exc:
        return {"id": case["id"], "error": str(exc), "seconds": time.monotonic() - started}
    seconds = time.monotonic() - started
    try:
        data = parse_json_loose(raw)
        valid = isinstance(data.get("reply"), str) and bool(data["reply"].strip())
    except ValueError:
        data, valid = {}, False
    tags = [normalize_tag(c.get("tag")) for c in data.get("corrections") or [] if isinstance(c, dict)]
    expected = set(case["expected"])
    if expected:
        hit = bool(expected & set(tags))
    else:
        hit = not tags  # frase correcta: no debe marcar errores
    return {
        "id": case["id"],
        "level": case["level"],
        "seconds": round(seconds, 2),
        "json": valid,
        "expected": sorted(expected),
        "tags": tags,
        "hit": hit,
        "reply": str(data.get("reply", raw))[:300],
    }


async def run_text(llm: LLMClient, level: str) -> dict:
    system = prompts.text_system(level, "story", 100, [], None)
    started = time.monotonic()
    try:
        data = await llm.chat_json([{"role": "system", "content": system}, {"role": "user", "content": "Topic: a day at the market"}])
    except (LLMUnavailable, ValueError) as exc:
        return {"level": level, "error": str(exc)}
    cov = vocab.coverage(str(data.get("text", "")), level)
    return {
        "level": level,
        "seconds": round(time.monotonic() - started, 2),
        "coverage": cov.coverage,
        "unknown": [u["lemma"] for u in cov.unknown][:15],
    }


def report(model: str, results: list[dict], texts: list[dict]) -> str:
    ok = [r for r in results if "error" not in r]
    secs = [r["seconds"] for r in ok]
    errors_cases = [r for r in ok if r["expected"]]
    clean_cases = [r for r in ok if not r["expected"]]
    lines = [
        f"# Evaluación del tutor: {model} ({date.today().isoformat()})",
        "",
        f"- Casos: {len(results)}, con error de conexión: {len(results) - len(ok)}",
    ]
    if secs:
        lines += [
            f"- Segundos por respuesta: mediana {statistics.median(secs):.1f}, peor {max(secs):.1f}",
            f"- JSON válido: {sum(r['json'] for r in ok)}/{len(ok)}",
            f"- Etiqueta esperada encontrada: {sum(r['hit'] for r in errors_cases)}/{len(errors_cases)}",
            f"- Frases correctas sin falsas alarmas: {sum(r['hit'] for r in clean_cases)}/{len(clean_cases)}",
        ]
    lines += ["", "| Caso | Nivel | Seg. | JSON | Esperado | Devolvió | Bien | Respuesta |", "|---|---|---|---|---|---|---|---|"]
    for r in results:
        if "error" in r:
            lines.append(f"| {r['id']} | | {r['seconds']:.1f} | | | error: {r['error'][:60]} | no | |")
            continue
        reply = r["reply"].replace("|", "/").replace("\n", " ")
        lines.append(
            f"| {r['id']} | {r['level']} | {r['seconds']} | {'sí' if r['json'] else 'no'} | {', '.join(r['expected']) or '(ninguno)'} "
            f"| {', '.join(r['tags']) or '(ninguno)'} | {'sí' if r['hit'] else 'no'} | {reply} |"
        )
    lines += ["", "## Textos generados", "", "| Nivel | Seg. | Cobertura | Palabras fuera de nivel |", "|---|---|---|---|"]
    for t in texts:
        if "error" in t:
            lines.append(f"| {t['level']} | | | error: {t['error'][:60]} |")
        else:
            lines.append(f"| {t['level']} | {t['seconds']} | {t['coverage']:.0%} | {', '.join(t['unknown'])} |")
    return "\n".join(lines) + "\n"


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--url", help="URL compatible con OpenAI (por defecto LLM_BASE_URL)")
    parser.add_argument("--modelo", help="Modelo (por defecto LLM_MODEL)")
    parser.add_argument("--clave", help="Clave de la API (por defecto LLM_API_KEY)")
    parser.add_argument("--razonamiento", help="reasoning_effort (none, low...)")
    parser.add_argument("--solo", type=int, default=0, help="Correr solo los primeros N casos")
    args = parser.parse_args()

    base = Settings()
    overrides = {"llm_fallback_base_url": "", "llm_fallback_model": "", "llm_timeout_seconds": 180}
    if args.url:
        overrides["llm_base_url"] = args.url
    if args.modelo:
        overrides["llm_model"] = args.modelo
    if args.clave:
        overrides["llm_api_key"] = args.clave
    if args.razonamiento is not None:
        overrides["llm_reasoning_effort"] = args.razonamiento
    settings = base.model_copy(update=overrides)
    llm = LLMClient(settings)

    cases = load_cases()
    if args.solo:
        cases = cases[: args.solo]
    print(f"Modelo {settings.llm_model} en {settings.llm_base_url}")
    print("Calentando el modelo (la primera carga no cuenta)...")
    try:
        await llm.chat([{"role": "user", "content": "Say hi."}])
    except LLMUnavailable as exc:
        raise SystemExit(f"No se pudo conectar con el modelo: {exc}")

    results = []
    for case in cases:
        r = await run_case(llm, case)
        results.append(r)
        print(f"  {r['id']}: {r.get('seconds', 0):.1f} s, {'bien' if r.get('hit') else 'revisar'}")
    texts = [await run_text(llm, lvl) for lvl in ("A1", "B1")]

    OUT.mkdir(parents=True, exist_ok=True)
    name = settings.llm_model.replace("/", "_").replace(":", "-")
    path = OUT / f"{name}-{date.today().isoformat()}.md"
    path.write_text(report(settings.llm_model, results, texts), encoding="utf-8")
    print(f"Informe: {path}")


if __name__ == "__main__":
    asyncio.run(main())
