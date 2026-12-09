
import os
import io
import json
import time
import threading
import socket
import hmac

from pathlib import Path
from http.server import BaseHTTPRequestHandler
from http.server import ThreadingHTTPServer

if os.name == "nt":
    os.environ["PHONEMIZER_ESPEAK_LIBRARY"] = (
        r"C:\Program Files\eSpeak NG\libespeak-ng.dll"
    )

import soundfile as sf
from kokoro_onnx import Kokoro

BASE = Path(__file__).resolve().parent
MODELOS = BASE / "kokoro-models"

MODELO = MODELOS / "kokoro-v1.0.onnx"
VOCES = MODELOS / "voices-v1.0.bin"

HOST = os.environ.get("KOKORO_HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8766"))
TOKEN = os.environ.get("VOICE_ES_KOKORO_TOKEN", "")

VOZ = "ef_dora"
IDIOMA = "es"
VELOCIDAD = 1.0

LOCK = threading.Lock()

print("Cargando Kokoro ONNX FP32...")

inicio = time.perf_counter()

motor = Kokoro(
    str(MODELO),
    str(VOCES)
)

print(
    f"Modelo cargado en "
    f"{time.perf_counter() - inicio:.3f} s"
)

print("Realizando calentamiento...")

motor.create(
    "Hola, buenos días.",
    voice=VOZ,
    speed=VELOCIDAD,
    lang=IDIOMA
)

motor.create(
    "¿Cómo se siente hoy?",
    voice=VOZ,
    speed=VELOCIDAD,
    lang=IDIOMA
)

print("Motor preparado correctamente.")


class Handler(BaseHTTPRequestHandler):

    def responder_json(self, datos, codigo=200):

        cuerpo = json.dumps(
            datos,
            ensure_ascii=False
        ).encode("utf-8")

        self.send_response(codigo)
        self.send_header(
            "Content-Type",
            "application/json; charset=utf-8"
        )
        self.send_header(
            "Content-Length", str(len(cuerpo))
        )
        self.end_headers()
        self.wfile.write(cuerpo)

    def do_GET(self):

        if self.path == "/health":

            self.responder_json({
                "ok": True,
                "engine": "kokoro-onnx",
                "model": "FP32",
                "voice": VOZ,
                "language": IDIOMA,
                "sample_rate": 24000,
                "ready": True
            })

        else:

            self.responder_json(
                {"error": "Ruta no encontrada"},
                404
            )

    def do_POST(self):

        if self.path != "/speak":

            self.responder_json(
                {"error": "Ruta no encontrada"},
                404
            )
            return

        if TOKEN and not hmac.compare_digest(self.headers.get("Authorization", "").encode(), ("Bearer " + TOKEN).encode()):
            self.responder_json({"error": "No autorizado"}, 401)
            return

        inicio_total = time.perf_counter()

        try:

            longitud = int(
                self.headers.get("Content-Length", 0)
            )

            if longitud <= 0 or longitud > 16384:
                raise ValueError("Solicitud invalida")

            datos = json.loads(
                self.rfile.read(longitud)
            )

            texto = datos.get("text", "")
            idioma = datos.get("lang", "es")

            if idioma != "es":
                raise ValueError("Idioma no soportado")

            if not isinstance(texto, str):
                raise ValueError("Texto invalido")

            texto = texto.strip()

            if not texto or len(texto) > 500:
                raise ValueError("Longitud invalida")

            texto = texto.replace(
                "TriageVoz", "Triaje Voz"
            )

        except (ValueError, TypeError):

            self.responder_json(
                {"error": "Solicitud invalida"},
                400
            )
            return

        try:

            with LOCK:

                inicio_tts = time.perf_counter()

                audio, sr = motor.create(
                    texto,
                    voice=VOZ,
                    speed=VELOCIDAD,
                    lang=IDIOMA
                )

                sintesis = (
                    time.perf_counter() - inicio_tts
                )

            duracion = len(audio) / sr

            if duracion <= 0:
                raise RuntimeError("Audio vacio")

            rtf = sintesis / duracion

            buffer = io.BytesIO()

            sf.write(
                buffer,
                audio,
                sr,
                format="WAV",
                subtype="PCM_16"
            )

            wav = buffer.getvalue()

            total = (
                time.perf_counter() - inicio_total
            )

            self.send_response(200)

            self.send_header(
                "Content-Type", "audio/wav"
            )

            self.send_header(
                "Content-Length", str(len(wav))
            )

            self.send_header(
                "X-Voice", VOZ
            )

            self.send_header(
                "X-Synthesis-Time",
                f"{sintesis:.3f}"
            )

            self.send_header(
                "X-Total-Time",
                f"{total:.3f}"
            )

            self.send_header(
                "X-Audio-Duration",
                f"{duracion:.3f}"
            )

            self.send_header(
                "X-RTF", f"{rtf:.3f}"
            )

            self.end_headers()
            self.wfile.write(wav)

            print(
                f"Sintesis: {sintesis:.3f} s | "
                f"Total: {total:.3f} s | "
                f"Audio: {duracion:.3f} s | "
                f"RTF: {rtf:.3f}",
                flush=True
            )

        except Exception as error:

            print(
                "Error:", type(error).__name__,
                flush=True
            )

            self.responder_json(
                {"error": "Error de sintesis"},
                500
            )


class DualStackServer(ThreadingHTTPServer):
    address_family = socket.AF_INET6

    def server_bind(self):
        self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        super().server_bind()


server_class = DualStackServer if ":" in HOST else ThreadingHTTPServer
servidor = server_class(
    (HOST, PORT),
    Handler
)

print("=" * 60)
print("MICROSERVICIO KOKORO TTS")
print(f"Direccion: http://{HOST}:{PORT}")
print("Motor: ONNX FP32")
print("Voz femenina:", VOZ)
print("=" * 60)

try:
    servidor.serve_forever()
except KeyboardInterrupt:
    print("\nServicio detenido.")
finally:
    servidor.server_close()
