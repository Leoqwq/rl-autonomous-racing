"""Serve the demo on localhost, with optional artwork from the local archive."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


PAIRED_ARTWORK = ('background.png', 'sprites.png')


class DemoHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, local_artwork=None, **kwargs):
        self.local_artwork = local_artwork
        super().__init__(*args, **kwargs)

    def translate_path(self, request_path):
        if self.local_artwork:
            route = urlsplit(request_path).path
            for name in PAIRED_ARTWORK:
                if route in (f'/assets/local/{name}', f'/assets/{name}'):
                    return str(self.local_artwork / name)
        return super().translate_path(request_path)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8765)
    args = parser.parse_args()
    repo = Path(__file__).resolve().parents[1]
    directory = repo / 'common/web'
    art = repo.parent / 'local/demo-assets'
    local_artwork = art if all((art / name).is_file() for name in PAIRED_ARTWORK) else None
    handler = partial(DemoHandler, directory=str(directory), local_artwork=local_artwork)
    with ThreadingHTTPServer(('127.0.0.1', args.port), handler) as server:
        print(f'Reinforcement Learning for Autonomous Racing: http://127.0.0.1:{args.port}', flush=True)
        if local_artwork:
            print('Using local demo artwork.', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
