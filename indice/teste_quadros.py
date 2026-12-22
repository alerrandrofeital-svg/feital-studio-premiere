"""Testes do formato de quadros variáveis (quadros.py). Uso: python -m unittest teste_quadros -v"""
import json, sys, tempfile, unittest
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import quadros


class Tempos(unittest.TestCase):
    def test_um_quadro_a_cada_3s_no_maximo_12(self):
        self.assertEqual(quadros.tempos_novos(0.4), [0.0])
        self.assertEqual(quadros.tempos_novos(3.0), [1.5])
        self.assertEqual(quadros.tempos_novos(9.0), [1.5, 4.5, 7.5])
        t = quadros.tempos_novos(300)
        self.assertEqual(len(t), 12)
        self.assertTrue(all(0 < x < 300 for x in t))
        self.assertEqual(t, sorted(t))

    def test_legado(self):
        self.assertEqual(quadros.tempos_legado(10), [1.0, 5.0, 9.0])
        self.assertEqual(quadros.tempos_legado(0.3), [0.0, 0.0, 0.0])


class Formato(unittest.TestCase):
    def setUp(self):
        # 3 itens: 2 quadros, 1 quadro, 3 quadros
        self.F = np.array([[1, 0], [0, 1], [1, 1], [0, 0], [2, 0], [0, 3]], dtype="float32")
        self.Q = quadros.Quadros(self.F, [2, 1, 3], [1.5, 4.5, 0.0, 1.0, 5.0, 9.0])

    def test_max_argmax_segundo(self):
        s = self.F @ np.array([0, 1], dtype="float32")    # [0, 1, 1, 0, 0, 3]
        np.testing.assert_array_equal(self.Q.max(s), [1, 1, 3])
        np.testing.assert_array_equal(self.Q.argmax(s), [1, 2, 5])
        np.testing.assert_array_equal(self.Q.melhor_seg(s), [4.5, 0.0, 9.0])

    def test_empate_fica_com_o_primeiro(self):
        s = np.zeros(6, dtype="float32")
        np.testing.assert_array_equal(self.Q.argmax(s), [0, 2, 3])

    def test_varias_consultas(self):
        s = self.F @ np.eye(2, dtype="float32")             # (M, 2)
        np.testing.assert_array_equal(self.Q.max(s), [[1, 1], [1, 1], [2, 3]])

    def test_media_mediana(self):
        s = np.array([1, 3, 5, 9, 1, 2], dtype="float32")
        np.testing.assert_allclose(self.Q.media(s), [2, 5, 4])
        np.testing.assert_allclose(self.Q.mediana(s), [2, 5, 2])

    def test_tres_e_itens(self):
        np.testing.assert_array_equal(self.Q.tres(), [[0, 0, 1], [2, 2, 2], [3, 4, 5]])
        sub = self.Q.itens([2, 0])
        np.testing.assert_array_equal(sub.cont, [3, 2])
        np.testing.assert_array_equal(sub.t, [1.0, 5.0, 9.0, 1.5, 4.5])

    def test_item_sem_quadro_e_erro(self):
        with self.assertRaises(ValueError): quadros.Quadros(self.F[:2], [2, 0], [0, 0])
        with self.assertRaises(ValueError): quadros.Quadros(self.F, [2, 1], [0] * 6)


class Leitura(unittest.TestCase):
    def test_clip_antigo_vira_achatado_com_tempos(self):
        V = np.random.rand(2, 3, 4).astype("float32")
        Q = quadros.de_clip(V, [{"duracao": 10}, {"duracao": 20}])
        self.assertEqual(Q.F.shape, (6, 4))
        np.testing.assert_allclose(Q.t, [1, 5, 9, 2, 10, 18])

    def test_clip_novo_usa_tempos_do_item(self):
        V = np.random.rand(3, 4).astype("float32")
        Q = quadros.de_clip(V, [{"tempos": [1.5, 4.5]}, {"tempos": [0.0]}])
        np.testing.assert_array_equal(Q.cont, [2, 1])
        with self.assertRaises(ValueError): quadros.de_clip(V, [{"tempos": [1.5]}])

    def test_siglip_antigo_e_novo(self):
        d = Path(tempfile.mkdtemp())
        V = np.zeros((2, 3, 4), dtype="float16"); V[0, 0, 0] = 1; V[0, 2, 1] = 1; V[1, 0, 2] = 1   # item 0: quadros 0 e 2; item 1: só 0
        np.save(d / "v.npy", V); (d / "c.json").write_text(json.dumps(["a", "b"]), encoding="utf-8")
        itens = [{"k": "a", "duracao": 10}, {"k": "x"}, {"k": "b", "duracao": 0.3}]
        Q, tem = quadros.siglip_alinhado(itens, d / "v.npy", d / "c.json", lambda i: i["k"])
        np.testing.assert_array_equal(Q.cont, [2, 1, 1])
        np.testing.assert_allclose(Q.t, [1.0, 9.0, 0.0, 0.0])
        np.testing.assert_array_equal(tem, [True, False, True])
        # grava no formato novo e lê de volta igual
        quadros.salvar_siglip(d / "v.npy", d / "c.json", ["a", "b"], [(Q.F[0:2], [1.0, 9.0]), (Q.F[3:4], [0.0])], 4)
        self.assertEqual(json.loads((d / "c.json").read_text(encoding="utf-8"))["versao"], 2)
        Q2, tem2 = quadros.siglip_alinhado(itens, d / "v.npy", d / "c.json", lambda i: i["k"])
        np.testing.assert_array_equal(Q2.cont, Q.cont); np.testing.assert_allclose(Q2.t, Q.t); np.testing.assert_array_equal(tem2, tem)
        np.testing.assert_array_equal(Q2.F, Q.F)


if __name__ == "__main__":
    unittest.main()
