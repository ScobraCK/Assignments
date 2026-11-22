from functools import partial
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path

HOST = "127.0.0.1"
PORT = 8000
WEBGL_ROOT = Path(__file__).resolve().parent

handler = partial(SimpleHTTPRequestHandler, directory=str(WEBGL_ROOT))
server = HTTPServer((HOST, PORT), handler)

print(f"WebGL root: {WEBGL_ROOT}")
print(f"Server running at http://{HOST}:{PORT}/")
print("Use the browser to navigate to folders and files.")
print("Press Ctrl+C to stop the server.")

try:
    server.serve_forever()
except KeyboardInterrupt:
    print("\nServer stopped.")
    server.server_close()
    
