"""Serve only common/web/ on localhost, regardless of the current working directory."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse

if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=8765)
    args=parser.parse_args()
    directory=Path(__file__).resolve().parents[1]/'common/web'
    handler=partial(SimpleHTTPRequestHandler,directory=str(directory))
    with ThreadingHTTPServer(('127.0.0.1',args.port),handler) as server:
        print(f'Reinforcement Learning for Autonomous Racing: http://127.0.0.1:{args.port}',flush=True)
        try: server.serve_forever()
        except KeyboardInterrupt: pass
