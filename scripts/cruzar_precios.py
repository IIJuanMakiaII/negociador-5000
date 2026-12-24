#!/usr/bin/env python3
"""Cruza precios publicados con el valor de guía (el avalúo oficial de data/carros.json y data/motos.json).

    python3 scripts/cruzar_precios.py                          # usa data/muestra_mercado.json
    python3 scripts/cruzar_precios.py --anuncios mis_precios.csv

NO descarga nada ni entra a ningún portal: solo lee archivos que ya tienes. Ver en el README los términos de uso.

El CSV propio necesita las columnas modo, anio y precio, más `id` (el de data/*.json) o `marca` y `linea`.
Son opcionales version, km y sitio. Acepta coma o punto y coma, y pesos escritos como 45.000.000.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

RAIZ = Path(__file__).resolve().parent.parent
MODOS = ("carros", "motos")
MINIMO = 2  # anuncios por línea para confiar en su mediana
CREIBLE = (0.4, 7)  # fuera de este rango casi siempre es un error del anuncio


def leer_json(nombre):
    return json.loads((RAIZ / "data" / f"{nombre}.json").read_text(encoding="utf-8"))


def cargar_guia():
    """Una fila por versión y año. Deja fuera las motos cuyo valor ya salió de anuncios: sería cruzarlas consigo mismas."""
    filas = [
        {"modo": modo, "id": r["id"], "marca": r["marca"], "linea": r["linea"], "version": r["version"], "anio": int(anio), "guia": valor}
        for modo in MODOS for r in leer_json(modo) if r.get("base_valor") != "anuncios" and not r.get("es_ejemplo")
        for anio, valor in r["valores_cop"].items() if valor > 0
    ]
    return pd.DataFrame(filas)


def cargar_muestra(ruta):
    d = json.loads(Path(ruta).read_text(encoding="utf-8"))
    anuncios = pd.concat([pd.DataFrame(d[m]).assign(modo=m) for m in MODOS], ignore_index=True)
    return anuncios, int(d["fecha"][:4])


def a_numero(serie):
    """'$ 45.000.000', '45,000,000' o 45000000 → 45000000. Lo vacío queda sin dato."""
    if pd.api.types.is_numeric_dtype(serie):
        return serie.astype(float)
    return pd.to_numeric(serie.astype("string").str.replace(r"\D", "", regex=True), errors="coerce").astype(float)


def normal(serie):
    return serie.astype("string").str.normalize("NFD").str.replace(r"[\u0300-\u036f]", "", regex=True).str.lower().str.strip()


def cargar_csv(ruta, guia):
    """Lee el CSV y le pone `ids`, las versiones que cada anuncio puede ser. Devuelve también las filas que no encontró."""
    d = pd.read_csv(ruta, sep=None, engine="python", dtype="string", encoding="utf-8-sig")
    d.columns = normal(pd.Series(d.columns)).str.replace("ano", "anio", regex=False).tolist()
    faltan = {"modo", "anio", "precio"} - set(d.columns)
    if faltan or not ("id" in d or {"marca", "linea"} <= set(d.columns)):
        raise ValueError(f"Al CSV le faltan columnas: {', '.join(sorted(faltan)) or 'id, o marca y linea'}")
    for c in ("id", "marca", "linea", "version", "km", "sitio"):
        if c not in d:
            d[c] = pd.NA
    d["precio"], d["km"], d["anio"] = a_numero(d["precio"]), a_numero(d["km"]), a_numero(d["anio"])
    d["modo"] = normal(d["modo"])
    d["fila"] = d.index + 2

    claves = guia.assign(**{f"_{c}": normal(guia[c]) for c in ("marca", "linea", "version")})
    por_id = d.dropna(subset=["id"]).merge(guia[["modo", "id", "anio"]], on=["modo", "id", "anio"])
    resto = d[d["id"].isna()].drop(columns="id").assign(**{f"_{c}": normal(d[c]) for c in ("marca", "linea", "version")})
    por_nombre = resto.merge(claves[["modo", "_marca", "_linea", "anio", "id", "_version"]].rename(columns={"_version": "_v"}), on=["modo", "_marca", "_linea", "anio"])
    por_nombre = por_nombre[por_nombre["_version"].isna() | (por_nombre["_version"] == por_nombre["_v"])]
    ids = pd.concat([por_id[["fila", "id"]], por_nombre[["fila", "id"]]]).groupby("fila")["id"].agg(list).rename("ids")
    listo = d.drop(columns="id").merge(ids, left_on="fila", right_index=True)
    valido = listo["precio"].gt(0)
    perdidas = d[~d["fila"].isin(listo.loc[valido, "fila"])]
    return listo.loc[valido, ["modo", "sitio", "ids", "anio", "precio", "km"]].astype({"anio": int}).reset_index(drop=True), perdidas


def ajuste_km(anuncios, config, anio_actual):
    """El mismo ajuste por kilometraje de la app. Sin kilometraje no se ajusta."""
    v = lambda k: config[k]["valor"]
    por_anio = anuncios["modo"].map({"carros": v("km_esperados_por_anio_carro"), "motos": v("km_esperados_por_anio_moto")})
    por_km = anuncios["modo"].map(v("ajuste_por_km"))
    esperado = (anio_actual - anuncios["anio"]).clip(lower=0) * por_anio
    tope = v("tope_ajuste_km")
    return ((esperado - anuncios["km"]) / 1000 * por_km).clip(-tope, tope).fillna(0)


def cruzar(anuncios, guia, config, anio_actual):
    """Agrega a cada anuncio el valor de guía ajustado y la relación precio / guía."""
    a = anuncios.reset_index(drop=True).rename_axis("anuncio").reset_index()
    largo = a[["anuncio", "modo", "anio", "ids"]].explode("ids").rename(columns={"ids": "id"}).merge(guia, on=["modo", "id", "anio"], how="left")
    # Si el anuncio no aclara la versión, se compara con la mediana de las posibles.
    por_anuncio = largo.groupby("anuncio").agg(guia=("guia", "median"), marca=("marca", "first"), linea=("linea", "first"))
    c = a.merge(por_anuncio, left_on="anuncio", right_index=True)
    c["guia_ajustada"] = c["guia"] * (1 + ajuste_km(c, config, anio_actual))
    c["relacion"] = c["precio"] / c["guia_ajustada"]
    c["creible"] = c["relacion"].between(*CREIBLE)
    return c


def resumir(cruce, por):
    g = cruce[cruce["creible"]].groupby(por)
    r = g.agg(anuncios=("precio", "size"), precio_mediano=("precio", "median"), guia_mediana=("guia_ajustada", "median"),
              relacion=("relacion", "median"), p25=("relacion", lambda x: x.quantile(0.25)), p75=("relacion", lambda x: x.quantile(0.75)))
    # Redondeo hacia arriba en .005, como en JavaScript, para poder comparar con factores_mercado.json.
    r[["relacion", "p25", "p75"]] = np.floor(r[["relacion", "p25", "p75"]] * 100 + 0.5) / 100
    return r.astype({"precio_mediano": "int64", "guia_mediana": "int64"}).reset_index()


def comparar_con_app(lineas):
    """Diferencia entre la relación por línea de este cruce y el factor que usa la app."""
    f = leer_json("factores_mercado")
    app = pd.DataFrame([{"modo": m, "marca": k.split("|")[0], "linea": k.split("|")[1], "factor_app": x["factor"]} for m in MODOS for k, x in f[m]["lineas"].items()])
    r = lineas.merge(app, on=["modo", "marca", "linea"], how="left")
    r["diferencia"] = (r["relacion"] - r["factor_app"]).round(2)
    return r


def main(argv=None):
    p = argparse.ArgumentParser(description="Cruza precios publicados con el valor de guía. No descarga nada.")
    p.add_argument("--anuncios", default=str(RAIZ / "data" / "muestra_mercado.json"), help="CSV o JSON con los precios publicados")
    p.add_argument("--salida", default=str(RAIZ / "salidas"), help="carpeta para los CSV de resultado")
    p.add_argument("--minimo", type=int, default=MINIMO, help="anuncios mínimos para mostrar una línea")
    o = p.parse_args(argv)

    guia, config = cargar_guia(), leer_json("config")
    try:
        if o.anuncios.lower().endswith(".json"):
            anuncios, anio_actual = cargar_muestra(o.anuncios)
        else:
            anuncios, perdidas = cargar_csv(o.anuncios, guia)
            anio_actual = pd.Timestamp.now(tz="America/Bogota").year
            if len(perdidas):
                print(f"{len(perdidas)} filas sin precio, o sin esa versión y año en la guía. Filas del CSV: {', '.join(map(str, perdidas['fila'].head(20)))}")
    except (OSError, ValueError, KeyError) as e:
        sys.exit(f"No se pudo leer {o.anuncios}: {e}")
    if anuncios.empty:
        sys.exit("Ningún anuncio coincide con la guía.")

    cruce = cruzar(anuncios, guia, config, anio_actual)
    lineas = comparar_con_app(resumir(cruce, ["modo", "marca", "linea"]))
    salida = Path(o.salida)
    salida.mkdir(parents=True, exist_ok=True)
    # Con ; y marca inicial, Excel en español abre bien columnas y tildes.
    csv = dict(index=False, sep=";", decimal=",", encoding="utf-8-sig")
    lineas.to_csv(salida / "precio_vs_guia_por_linea.csv", **csv)
    cruce.assign(ids=cruce["ids"].str.join(" ")).round({"guia_ajustada": 0, "relacion": 3}).to_csv(salida / "anuncios_cruzados.csv", **csv)

    print(f"{len(cruce)} anuncios cruzados; {int((~cruce['creible']).sum())} con una relación increíble quedaron fuera de los promedios.\n")
    print(resumir(cruce, ["modo"]).to_string(index=False))
    confiables = lineas[lineas["anuncios"] >= o.minimo].sort_values("relacion")
    columnas = ["modo", "marca", "linea", "anuncios", "relacion", "p25", "p75"]
    if len(confiables):
        print("\nMás cerca de la guía o por debajo:\n" + confiables[columnas].head(8).to_string(index=False))
        print("\nMás por encima de la guía:\n" + confiables[columnas].tail(8).iloc[::-1].to_string(index=False))
    print(f"\nRelación 1,20 = piden 20 % más que la guía. Son precios pedidos, no de cierre.\nArchivos en {salida}")


if __name__ == "__main__":
    main()
