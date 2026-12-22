"""Acha o rosto ao longo de um vídeo (10 amostras por segundo) para a "câmera no rosto" do painel.

uso: python rosto.py <video> <saida.json> [--amostras 10]
Saída: {"W", "H", "fps", "dur", "amostras": [[t, cx, cy, larg, alt] ou [t, null...]]}  (cx, cy, larg, alt em fração do quadro)
Se a saída já existe e é mais nova que o vídeo, não refaz.
"""
import json, sys, os
from pathlib import Path
import cv2

AQUI = Path(__file__).parent


def main():
    vid, out = Path(sys.argv[1]), Path(sys.argv[2])
    n_s = float(sys.argv[sys.argv.index("--amostras") + 1]) if "--amostras" in sys.argv else 10.0
    if out.exists() and out.stat().st_mtime > vid.stat().st_mtime:
        print("cache"); return
    import mediapipe as mp
    from mediapipe.tasks.python import vision, BaseOptions
    det = vision.FaceDetector.create_from_options(vision.FaceDetectorOptions(
        base_options=BaseOptions(model_asset_path=str(AQUI / "modelos" / "blaze_face_short_range.tflite")), min_detection_confidence=0.45))
    cap = cv2.VideoCapture(str(vid))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30; total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    passo = max(1, round(fps / n_s)); am, W, H, i, ant = [], 0, 0, 0, None
    while True:
        ok = cap.grab()
        if not ok: break
        if i % passo == 0:
            ok, f = cap.retrieve()
            if not ok: break
            H, W = f.shape[:2]
            # rosto pequeno em plano aberto: o modelo "curto" gosta de rosto grande; tenta também a metade de cima ampliada
            r = det.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(f, cv2.COLOR_BGR2RGB)))
            d = list(r.detections); dy, esc = 0, 1
            if not d:
                cima = cv2.resize(f[: H // 2], (W * 2, H)); esc = 2
                d = list(det.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(cima, cv2.COLOR_BGR2RGB))).detections)
            if d:
                # mais de um rosto: fica com o maior, mas prefere o que está perto do rosto anterior (não pula de pessoa)
                def nota(x):
                    b = x.bounding_box; cx = (b.origin_x + b.width / 2) / esc / W; s = b.width / esc / W
                    return s - (abs(cx - ant[0]) * 0.8 if ant else 0)
                b = max(d, key=nota).bounding_box
                cx = (b.origin_x + b.width / 2) / esc / W; cy = (b.origin_y + b.height / 2) / esc / H
                am.append([round(i / fps, 3), round(cx, 4), round(cy, 4), round(b.width / esc / W, 4), round(b.height / esc / H, 4)]); ant = (cx, cy)
            else:
                am.append([round(i / fps, 3), None, None, None, None])
            if len(am) % 50 == 0: print(f"{i}/{total}", flush=True)
        i += 1
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"W": W, "H": H, "fps": fps, "dur": i / fps, "amostras": am}), encoding="utf-8")
    acha = sum(1 for a in am if a[1] is not None)
    print(f"ok {acha}/{len(am)} amostras com rosto")


if __name__ == "__main__":
    main()
