"""IP kamera (RTSP, masalan EZVIZ H6c) -> ImoKo'prik veb sahifasi.
Sahifani va kameradan kelgan kadrlarni bitta lokal serverdan beradi; imo tanish o'zgarmaydi (brauzerda).
Ishga tushirish: kamera.bat  (yoki: set KAMERA_PAROL=<yorliqdagi kod> && python kamera.py)
So'ng http://localhost:8000 -> «IP kamera». Kadrlar diskka yozilmaydi, server faqat shu kompyuterga ochiq."""
import getpass, os, socket, sys, threading, time
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, parse_qs, quote
import cv2

IP = os.environ.get("KAMERA_IP", "")
YOL = os.environ.get("KAMERA_YOL", "/Streaming/Channels/102")   # sub-oqim 768x432 10 fps; asosiy: /H.264 (1080p, og'irroq)
PORT = int(os.environ.get("PORT", 8000))
WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")

shart = threading.Condition()
kadr, kadr_id, holat = None, 0, "kameraga ulanmoqda"


def oqim():
    global kadr, kadr_id, holat
    os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "rtsp_transport;tcp"
    url = f"rtsp://admin:{quote(os.environ['KAMERA_PAROL'], safe='')}@{IP}:554{YOL}"
    while True:
        cap = cv2.VideoCapture(url, cv2.CAP_FFMPEG, [cv2.CAP_PROP_N_THREADS, 1])   # 1 ip: kechikish ~0.6 s (ko'p ipda ~1.6 s)
        if not cap.isOpened():
            holat = "kameraga ulanib bo'lmadi (IP yoki kod?)"
        while cap.isOpened():
            ok, f = cap.read()
            if not ok:
                break
            jpg = cv2.imencode(".jpg", f, [cv2.IMWRITE_JPEG_QUALITY, 80])[1].tobytes()
            with shart:
                kadr, kadr_id, holat = jpg, kadr_id + 1, "ok"
                shart.notify_all()
        cap.release()
        if holat == "ok":
            holat = "kamera uzildi, qayta ulanmoqda"
        print("Kamera:", holat, flush=True)
        time.sleep(2)


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"                 # keep-alive: har kadrga yangi ulanish ochilmaydi

    def do_GET(self):
        u = urlparse(self.path)
        if u.path != "/kamera.jpg":
            return super().do_GET()
        try:
            after = int(parse_qs(u.query).get("after", ["0"])[0])
        except ValueError:
            after = 0
        with shart:                               # brauzer oldingi kadrdan keyingi YANGI kadrni kutadi: takror kadr yo'q
            if after > kadr_id:                   # server qayta ishga tushgan, sahifa eski raqamni so'rayapti
                after = 0
            shart.wait_for(lambda: kadr_id > after, timeout=3)
            jpg, n = kadr, kadr_id
        if jpg is None or n <= after:
            self.send_response(503, holat.encode("ascii", "replace").decode())
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        self.send_response(200)
        for k, v in (("Content-Type", "image/jpeg"), ("Content-Length", str(len(jpg))), ("X-Kadr", str(n)),
                     ("Cache-Control", "no-store")):
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(jpg)

    def end_headers(self):                        # sahifa fayllari keshdan eskisi olinmasin
        if not self.path.startswith("/kamera.jpg"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, format, *args):         # har kadr uchun log shart emas
        pass


def parol():
    """KAMERA_PAROL: muhit -> KameraAI DPAPI ombori (shu kompyuterda bo'lsa) -> yashirin so'rash. Qiymat chiqarilmaydi."""
    if not os.environ.get("KAMERA_PAROL"):
        # Optional local secret-store integration; no developer-specific paths are embedded.
        secret_store = os.environ.get("KAMERA_SIRLAR")
        if secret_store:
            sys.path.insert(0, secret_store)
            try:
                import sirlar
                sirlar.muhitga(["KAMERA_PAROL"])
            except ImportError:
                pass
    if not os.environ.get("KAMERA_PAROL"):
        os.environ["KAMERA_PAROL"] = getpass.getpass("Kamera kodi (yorliqdagi verification code): ").strip()
    if not os.environ["KAMERA_PAROL"]:
        raise SystemExit("Kamera kodi kiritilmadi.")


if __name__ == "__main__":
    if not IP:
        IP = input("Kamera IP manzili (KAMERA_IP): ").strip()
    if not IP:
        raise SystemExit("Kamera IP manzili kiritilmadi.")
    parol()
    threading.Thread(target=oqim, daemon=True).start()
    h = partial(Handler, directory=WEB)
    try:   # Windows'da «localhost» avval ::1 ga uriladi; faqat 127.0.0.1 bo'lsa har ulanish ~2 s kutadi
        v6 = type("V6", (ThreadingHTTPServer,), {"address_family": socket.AF_INET6})(("::1", PORT), h)
        threading.Thread(target=v6.serve_forever, daemon=True).start()
    except OSError:
        pass
    print(f"ImoKo'prik + IP kamera {IP}{YOL}: http://localhost:{PORT}  (to'xtatish: Ctrl+C)", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), h).serve_forever()