"""python3 -m unittest discover tests   (necesita pandas: pip install -r scripts/requirements.txt)"""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import cruzar_precios as c  # noqa: E402
import pandas as pd  # noqa: E402


class Cruce(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.guia, cls.config = c.cargar_guia(), c.leer_json("config")

    def test_coincide_con_la_calibracion_en_javascript(self):
        anuncios, anio = c.cargar_muestra(c.RAIZ / "data" / "muestra_mercado.json")
        cruce = c.cruzar(anuncios, self.guia, self.config, anio)
        self.assertFalse(cruce["guia"].isna().any())
        lineas = c.comparar_con_app(c.resumir(cruce, ["modo", "marca", "linea"]))
        con = lineas[lineas["anuncios"] >= c.MINIMO]
        self.assertEqual(len(con), sum(len(c.leer_json("factores_mercado")[m]["lineas"]) for m in c.MODOS))
        self.assertLessEqual(con["diferencia"].abs().max(), 0.01)

    def test_relacion_y_ajuste_por_kilometraje(self):
        g = pd.DataFrame([{"modo": "carros", "id": i, "marca": "M", "linea": "L", "version": i, "anio": 2020, "guia": v} for i, v in (("a", 10e6), ("b", 20e6))])
        por_anio = self.config["km_esperados_por_anio_carro"]["valor"]
        a = pd.DataFrame([{"modo": "carros", "ids": ["a", "b"], "anio": 2020, "precio": 18e6, "km": 6.0 * por_anio},
                          {"modo": "carros", "ids": ["a"], "anio": 2020, "precio": 12e6, "km": None}, {"modo": "carros", "ids": ["a"], "anio": 2020, "precio": 1e9, "km": None}])
        r = c.cruzar(a, g, self.config, 2026)
        self.assertAlmostEqual(r["relacion"][0], 1.2)
        self.assertAlmostEqual(r["relacion"][1], 1.2)
        self.assertEqual(r["creible"].tolist(), [True, True, False])

    def test_csv_propio(self):
        uno = self.guia[self.guia["modo"] == "carros"].iloc[0]
        with tempfile.TemporaryDirectory() as carpeta:
            ruta = Path(carpeta) / "precios.csv"
            ruta.write_text(f"Modo;Marca;Línea;Versión;Año;Precio;Km\ncarros;{uno.marca.upper()};{uno.linea};{uno.version};{uno.anio};$ 45.000.000;80.000\n"
                            f"carros;{uno.marca};{uno.linea};;{uno.anio};50000000;\ncarros;Nadie;Nada;;2020;1;\n", encoding="utf-8")
            listo, perdidas = c.cargar_csv(ruta, self.guia)
            self.assertEqual(listo["precio"].tolist(), [45e6, 50e6])
            self.assertEqual(listo["ids"][0], [uno.id])
            self.assertIn(uno.id, listo["ids"][1])
            self.assertEqual(perdidas["fila"].tolist(), [4])
            ruta.write_text("marca,precio\nx,1\n", encoding="utf-8")
            with self.assertRaises(ValueError):
                c.cargar_csv(ruta, self.guia)


if __name__ == "__main__":
    unittest.main()
