"""Control de ERR-010 (L-010): un riesgo sin corrección se acepta por escrito, con alcance y vencimiento.

Lee el JSON de ``pip-audit -f json`` y ``auditoria-excepciones.toml``. Solo biblioteca estándar.

Uso::

    python scripts/auditar_dependencias.py auditoria.json [--excepciones auditoria-excepciones.toml]
        [--requisitos requisitos.txt]

Sale con 1 si:
  1. hay una vulnerabilidad que no está exceptuada (la excepción vale solo para aviso + paquete + versión
     exacta; si el paquete sube de versión y sigue afectado, falla en lugar de pasar en silencio);
  2. una excepción venció (el día del vencimiento todavía vale; al siguiente falla);
  3. un aviso exceptuado ya tiene versión corregida (hay que actualizar);
  4. una excepción sobra porque el aviso ya no aparece;
  5. el resultado de ``pip-audit`` falta, no se puede leer o está vacío, o alguna dependencia se omitió
     (``skip_reason``): una auditoría vacía o incompleta no puede pasar en verde.
  6. una excepción dice «pendiente» en ``aprobado_por``: falta la aprobación de la persona responsable;
  7. con ``--requisitos`` (el export del lock), algún paquete del export no aparece en el JSON, o el export
     no trae ningún paquete. Solo se permiten los omitidos de ``OMITIDOS_PERMITIDOS``.
  8. una dependencia temporal (``[[temporal]]``) venció, vence a más de 180 días o ya no está en el lock
     (con ``--requisitos``, el export; sin él, los paquetes que audita pip-audit).
También sale con 1 si una excepción vence a más de 45 días (para que nadie ponga 2099).

Una ``[[temporal]]`` (paquete, motivo, responsable, vence) es un paquete que se acepta con fecha de salida,
por ejemplo ``meteorjson`` hasta que Trail of Bits deje de mantenerlo. Su tope es de 180 días, no de 45, y
**nunca silencia una vulnerabilidad**: un aviso de ese paquete sigue necesitando su ``[[excepcion]]``.
Sale con 2 si los argumentos, o los archivos de excepciones o de requisitos, no son legibles o no valen.
"""

import argparse
import json
import re
import sys
import tomllib
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path
from typing import Any, Final

EXCEPCIONES_POR_DEFECTO: Final[Path] = Path(__file__).resolve().parents[1] / "auditoria-excepciones.toml"
CAMPOS: Final[frozenset[str]] = frozenset({"id", "paquete", "version", "motivo", "aprobado_por", "vence"})
CAMPOS_TEMPORAL: Final[frozenset[str]] = frozenset({"paquete", "motivo", "responsable", "vence"})
MAXIMO_DIAS: Final[int] = 45
MAXIMO_DIAS_TEMPORAL: Final[int] = 180
# pip-audit descarta sin avisar los paquetes cuyo marcador de entorno no aplica a la máquina que audita
# (la CI es Linux). Solo estos dos se permiten omitir, y solo si su línea del export trae el marcador que
# los excluye de Linux: ninguno se instala en la imagen. Cualquier otro paquete ausente del JSON falla.
OMITIDOS_PERMITIDOS: Final[dict[str, str]] = {
    "pywin32": "sys_platform == 'win32'",
    "httpx2-jsfetch": "sys_platform == 'emscripten'",
}
_PIN: Final = re.compile(
    r"^([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[[^\]]*\])?==([^\s;\\]+)\s*(?:;\s*([^\\]*?))?\s*\\?\s*$"
)


class FormatoInvalidoError(Exception):
    """El archivo de excepciones no se puede leer o no cumple el formato (código de salida 2)."""


@dataclass(frozen=True, slots=True)
class Excepcion:
    """Un riesgo aceptado por escrito para un aviso de un paquete."""

    id: str
    paquete: str
    version: str
    motivo: str
    aprobado_por: str
    vence: date


@dataclass(frozen=True, slots=True)
class Temporal:
    """Un paquete que se acepta solo hasta una fecha (no silencia ninguna vulnerabilidad)."""

    paquete: str
    motivo: str
    responsable: str
    vence: date


def normalizar(nombre: str) -> str:
    """Nombre canónico PEP 503 del paquete."""
    return re.sub(r"[-_.]+", "-", nombre).strip().lower()


def _leer_toml(ruta: Path) -> dict[str, list[dict[str, Any]]]:
    """Lee el TOML: solo ``excepcion`` y ``temporal``, cada una como lista de tablas."""
    try:
        with ruta.open("rb") as archivo:
            datos = tomllib.load(archivo)
    except (OSError, tomllib.TOMLDecodeError) as error:
        raise FormatoInvalidoError(f"No se puede leer {ruta.name}: {type(error).__name__}.") from error
    extra = set(datos) - {"excepcion", "temporal"}
    if extra:
        raise FormatoInvalidoError(f"Claves desconocidas en {ruta.name}: {', '.join(sorted(extra))}.")
    for tabla in ("excepcion", "temporal"):
        entradas = datos.get(tabla, [])
        if not isinstance(entradas, list) or not all(isinstance(e, dict) for e in entradas):
            raise FormatoInvalidoError(f"«{tabla}» debe ser una lista de tablas ([[{tabla}]]).")
    return {"excepcion": datos.get("excepcion", []), "temporal": datos.get("temporal", [])}


def _validar_entrada(
    entrada: dict[str, Any], etiqueta: str, campos: frozenset[str], textos: tuple[str, ...]
) -> None:
    """Todos los campos, ninguno desconocido, los textos no vacíos y ``vence`` como fecha sin comillas."""
    faltan = campos - set(entrada)
    sobran = set(entrada) - campos
    if faltan or sobran:
        raise FormatoInvalidoError(
            f"{etiqueta}: faltan {sorted(faltan) or 'nada'}, "
            f"campos desconocidos {sorted(sobran) or 'ninguno'}."
        )
    for campo in textos:
        if not isinstance(entrada[campo], str) or not entrada[campo].strip():
            raise FormatoInvalidoError(f"{etiqueta}: «{campo}» debe ser un texto no vacío.")
    if (
        type(entrada["vence"]) is not date
    ):  # un datetime o un texto no valen: la fecha va sin comillas ni hora
        raise FormatoInvalidoError(f"{etiqueta}: «vence» debe ser una fecha AAAA-MM-DD.")


def cargar_excepciones(ruta: Path) -> list[Excepcion]:
    """Lee y valida las ``[[excepcion]]``: todos los campos, ninguno desconocido, sin ids repetidos."""
    excepciones: list[Excepcion] = []
    vistos: set[str] = set()
    for posicion, entrada in enumerate(_leer_toml(ruta)["excepcion"], start=1):
        _validar_entrada(
            entrada, f"Excepción {posicion}", CAMPOS, ("id", "paquete", "version", "motivo", "aprobado_por")
        )
        identificador = entrada["id"].strip()
        if identificador.upper() in vistos:
            raise FormatoInvalidoError(f"Aviso repetido en las excepciones: {identificador}.")
        vistos.add(identificador.upper())
        excepciones.append(
            Excepcion(
                identificador,
                normalizar(entrada["paquete"]),
                entrada["version"].strip(),
                entrada["motivo"].strip(),
                entrada["aprobado_por"].strip(),
                entrada["vence"],
            )
        )
    return excepciones


def cargar_temporales(ruta: Path) -> list[Temporal]:
    """Lee y valida las ``[[temporal]]``: todos los campos, ninguno desconocido, sin paquetes repetidos."""
    temporales: list[Temporal] = []
    vistos: set[str] = set()
    for posicion, entrada in enumerate(_leer_toml(ruta)["temporal"], start=1):
        _validar_entrada(
            entrada, f"Temporal {posicion}", CAMPOS_TEMPORAL, ("paquete", "motivo", "responsable")
        )
        paquete = normalizar(entrada["paquete"])
        if paquete in vistos:
            raise FormatoInvalidoError(f"Paquete repetido en las temporales: {paquete}.")
        vistos.add(paquete)
        temporales.append(
            Temporal(paquete, entrada["motivo"].strip(), entrada["responsable"].strip(), entrada["vence"])
        )
    return temporales


def _leer_auditoria(ruta: Path) -> tuple[list[dict[str, Any]], list[str]]:
    """Dependencias del JSON de pip-audit; si no se puede leer, devuelve el error en la segunda lista."""
    try:
        datos = json.loads(ruta.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        return [], [f"No se pudo leer el resultado de pip-audit ({ruta.name}): {type(error).__name__}."]
    dependencias = datos.get("dependencies") if isinstance(datos, dict) else None
    if not isinstance(dependencias, list) or not all(
        isinstance(d, dict) and isinstance(d.get("name"), str) for d in dependencias
    ):
        return [], [f"El resultado de pip-audit ({ruta.name}) no tiene el formato esperado."]
    return dependencias, []


def _avisos_de(dependencia: dict[str, Any]) -> list[dict[str, Any]] | None:
    """Avisos de una dependencia (``None`` si el formato no es el esperado)."""
    vulns = dependencia.get("vulns")
    if not isinstance(vulns, list) or not all(
        isinstance(v, dict) and isinstance(v.get("id"), str) for v in vulns
    ):
        return None
    return vulns


def evaluar(dependencias: list[dict[str, Any]], excepciones: list[Excepcion], hoy: date) -> list[str]:
    """Problemas encontrados (lista vacía = la auditoría pasa)."""
    problemas: list[str] = []
    if not dependencias:
        return ["pip-audit no auditó ninguna dependencia: una auditoría vacía no puede pasar en verde."]
    limite = hoy + timedelta(days=MAXIMO_DIAS)
    for e in excepciones:
        if "pendiente" in e.aprobado_por.lower():
            problemas.append(
                f"Falta la aprobación de {e.id} ({e.paquete}): aprobado_por dice «{e.aprobado_por}». "
                "Un riesgo aceptado necesita el nombre de quien lo aprobó."
            )
        if e.vence < hoy:
            problemas.append(
                f"Excepción vencida: {e.id} ({e.paquete}) venció el {e.vence}. Corrige o renueva con motivo."
            )
        elif e.vence > limite:
            problemas.append(
                f"Excepción con vencimiento demasiado lejano: {e.id} vence el {e.vence}; "
                f"el máximo son {MAXIMO_DIAS} días desde hoy ({limite})."
            )
    vistos: set[tuple[str, str]] = set()  # (id de la excepción, paquete) que sí aparecieron
    for dependencia in dependencias:
        nombre = dependencia["name"]
        paquete = normalizar(nombre)
        if "skip_reason" in dependencia:
            problemas.append(
                f"pip-audit omitió {nombre}: {dependencia['skip_reason']}. "
                "Una dependencia sin auditar no puede pasar."
            )
            continue
        avisos = _avisos_de(dependencia)
        if avisos is None:
            problemas.append(f"Formato inesperado en el resultado de pip-audit para {nombre}.")
            continue
        for aviso in avisos:
            nombres = {
                aviso["id"].upper(),
                *(a.upper() for a in aviso.get("aliases") or [] if isinstance(a, str)),
            }
            exceptuada = next(
                (e for e in excepciones if e.paquete == paquete and e.id.upper() in nombres), None
            )
            if exceptuada is None:
                problemas.append(
                    f"Vulnerabilidad sin excepción: {aviso['id']} en {nombre} "
                    f"{dependencia.get('version', '')}."
                )
                continue
            vistos.add((exceptuada.id, exceptuada.paquete))
            if str(dependencia.get("version", "")).strip() != exceptuada.version:
                problemas.append(
                    f"{aviso['id']} afecta a {nombre} {dependencia.get('version', '?')}, pero la excepción "
                    f"vale solo para la versión {exceptuada.version}. Revisa la excepción con la nueva "
                    "(el bloqueo de las trazas no depende de ella: ver METEORJSON_PRIMERA_REVISADA en "
                    "src/sb_asistente/proteccion_trazas.py)."
                )
                continue
            if aviso.get("fix_versions"):
                corregidas = ", ".join(str(v) for v in aviso["fix_versions"])
                problemas.append(
                    f"{aviso['id']} en {nombre} ya tiene versión corregida ({corregidas}): "
                    "actualiza el paquete y borra la excepción."
                )
    for e in excepciones:
        if (e.id, e.paquete) not in vistos:
            problemas.append(
                f"Excepción que sobra: {e.id} ({e.paquete}) ya no aparece en la auditoría. Bórrala."
            )
    return problemas


def evaluar_temporales(temporales: list[Temporal], paquetes: set[str], hoy: date) -> list[str]:
    """Temporales vencidas, a más de 180 días o que ya no están en el lock (no mira vulnerabilidades)."""
    problemas: list[str] = []
    limite = hoy + timedelta(days=MAXIMO_DIAS_TEMPORAL)
    for t in temporales:
        if t.vence < hoy:
            problemas.append(
                f"Dependencia temporal vencida: {t.paquete} venció el {t.vence} "
                f"(responsable: {t.responsable}). "
                "Quítala del lock o renueva con motivo."
            )
        elif t.vence > limite:
            problemas.append(
                f"Dependencia temporal con vencimiento demasiado lejano: {t.paquete} vence el {t.vence}; "
                f"el máximo son {MAXIMO_DIAS_TEMPORAL} días desde hoy ({limite})."
            )
        if t.paquete not in paquetes:
            problemas.append(
                f"Temporal que sobra: {t.paquete} ya no está en el lock. Bórrala de las temporales."
            )
    return problemas


def leer_requisitos(ruta: Path) -> dict[str, list[str]]:
    """Paquetes del export del lock con los marcadores de cada línea (vacío = sin marcador)."""
    try:
        lineas = ruta.read_text(encoding="utf-8").splitlines()
    except (OSError, ValueError) as error:
        raise FormatoInvalidoError(f"No se puede leer {ruta.name}: {type(error).__name__}.") from error
    paquetes: dict[str, list[str]] = {}
    for linea in lineas:
        coincide = _PIN.match(linea.strip())
        if coincide:
            paquetes.setdefault(normalizar(coincide.group(1)), []).append((coincide.group(3) or "").strip())
    return paquetes


def verificar_cobertura(dependencias: list[dict[str, Any]], requisitos: dict[str, list[str]]) -> list[str]:
    """Todo paquete del export debe estar en el JSON, salvo los omitidos permitidos con su marcador."""
    if not requisitos:
        return ["El export del lock no trae ningún paquete: no hay nada que comparar con la auditoría."]
    auditados = {normalizar(d["name"]) for d in dependencias}
    problemas: list[str] = []
    for paquete in sorted(set(requisitos) - auditados):
        marcador = OMITIDOS_PERMITIDOS.get(paquete)
        if marcador and all(marcador in m for m in requisitos[paquete]):
            continue
        detalle = f" (solo se permite con el marcador {marcador})" if marcador else ""
        problemas.append(f"pip-audit no auditó {paquete}, que está en el lock{detalle}.")
    return problemas


def main(argv: list[str] | None = None, hoy: date | None = None) -> int:
    """Punto de entrada; ``hoy`` solo se inyecta en las pruebas (la línea de comandos no lo cambia)."""
    parser = argparse.ArgumentParser(description="Valida el resultado de pip-audit contra las excepciones.")
    parser.add_argument("auditoria", type=Path, help="JSON de `pip-audit -f json`")
    parser.add_argument("--excepciones", type=Path, default=EXCEPCIONES_POR_DEFECTO)
    parser.add_argument("--requisitos", type=Path, help="export del lock con el que se compara la cobertura")
    try:
        args = parser.parse_args(argv)
    except SystemExit:
        return 2
    hoy = hoy or date.today()
    try:
        excepciones = cargar_excepciones(args.excepciones)
        temporales = cargar_temporales(args.excepciones)
        requisitos = leer_requisitos(args.requisitos) if args.requisitos else None
    except FormatoInvalidoError as error:
        print(f"ERROR de formato: {error}", file=sys.stderr)
        return 2
    dependencias, problemas = _leer_auditoria(args.auditoria)
    if not problemas:
        problemas = evaluar(dependencias, excepciones, hoy)
        if requisitos is not None:
            problemas += verificar_cobertura(dependencias, requisitos)
        paquetes_del_lock = (
            set(requisitos) if requisitos is not None else {normalizar(d["name"]) for d in dependencias}
        )
        problemas += evaluar_temporales(temporales, paquetes_del_lock, hoy)
    if problemas:
        for problema in problemas:
            print(f"ERROR: {problema}", file=sys.stderr)
        return 1
    print(
        f"Auditoría en verde: {len(dependencias)} dependencias, {len(excepciones)} excepciones vigentes, "
        f"{len(temporales)} temporales vigentes."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
