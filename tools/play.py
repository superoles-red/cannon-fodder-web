"""Serve the web build on loopback and optionally expose a local CF1 data file."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse
import errno
import hashlib
import urllib.request
import webbrowser

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DAT = Path.home() / 'Downloads' / 'Cannon Fodder 1 + 2' / '1' / 'CF_ENG.DAT'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dat', type=Path, default=DEFAULT_DAT)
    parser.add_argument('--port', type=int, default=8768)
    parser.add_argument('--no-open', action='store_true')
    args = parser.parse_args()

    marker = hashlib.sha256((str(ROOT) + str(args.dat.resolve())).encode()).hexdigest().encode()
    url = f'http://127.0.0.1:{args.port}/?local'

    class Handler(SimpleHTTPRequestHandler):
        def do_GET(self):
            if self.path == '/_instance':
                self.send_response(200)
                self.send_header('Content-Length', str(len(marker)))
                self.end_headers()
                self.wfile.write(marker)
                return
            if self.path != '/_original':
                return super().do_GET()
            if not args.dat.is_file():
                return self.send_error(404)
            data = args.dat.read_bytes()
            self.send_response(200)
            self.send_header('Content-Type', 'application/octet-stream')
            self.send_header('Content-Length', str(len(data)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(data)

    factory = partial(Handler, directory=str(ROOT / 'web'))
    try:
        server = ThreadingHTTPServer(('127.0.0.1', args.port), factory)
    except OSError as error:
        if error.errno != errno.EADDRINUSE:
            raise
        try:
            with urllib.request.urlopen(f'http://127.0.0.1:{args.port}/_instance', timeout=2) as response:
                same_server = response.read(len(marker) + 1) == marker
        except OSError:
            same_server = False
        if not same_server:
            parser.exit(1, f'Порт {args.port} занят. Укажите другой через --port.\n')
        if not args.no_open:
            webbrowser.open(url)
        print(url)
        return

    with server:
        url = f'http://127.0.0.1:{server.server_port}/?local'
        print(url, flush=True)
        if not args.no_open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
