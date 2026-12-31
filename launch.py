"""Start the workspace and optional local model together without changing system settings."""
import http.client
import json
import os
import shutil
import socket
import subprocess
import time
from contextlib import contextmanager

from werkzeug.serving import make_server

from server import create_app

HOST = "127.0.0.1"


def ready(port):
    client = http.client.HTTPConnection(HOST, port, timeout=1)
    try:
        client.request("GET", "/api/tags")
        response = client.getresponse()
        return response.status == 200 and isinstance(json.loads(response.read()).get("models"), list)
    except (OSError, ValueError, AttributeError, http.client.HTTPException):
        return False
    finally:
        client.close()


@contextmanager
def local_model():
    """Reuse a running Ollama service, or manage an isolated instance on a free port."""
    port = os.environ.get("SUPPORTMIND_PORT")
    exe = shutil.which("ollama")
    if port or not exe or ready(11434):
        yield int(port or 11434)
        return
    with socket.socket() as probe:
        probe.bind((HOST, 0))
        free = str(probe.getsockname()[1])
    env = dict(os.environ, OLLAMA_HOST=HOST + ":" + free,
               OLLAMA_NO_CLOUD="1", OLLAMA_NUM_PARALLEL="1")
    child = subprocess.Popen([exe, "serve"], env=env, stdin=subprocess.DEVNULL,
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(25):
            if child.poll() is not None or ready(int(free)):
                break
            time.sleep(0.25)
        os.environ["SUPPORTMIND_PORT"] = free
        yield int(free)
    finally:
        os.environ.pop("SUPPORTMIND_PORT", None)
        if child.poll() is None:
            child.terminate()
            child.wait(timeout=10)


def bind(app):
    # Reserve the actual socket before reporting a URL, including when 5078 is busy.
    with socket.socket() as probe:
        try:
            probe.bind((HOST, 5078))
            port = 5078
        except OSError:
            port = 0
    return make_server(HOST, port, app, threaded=True)


if __name__ == "__main__":
    with local_model() as port, bind(create_app()) as server:
        print("Ollama reachable." if ready(port) else "Model offline. FAQ replies are available.")
        print(f"Open http://{HOST}:{server.server_port}/  |  Ctrl+C to stop", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
