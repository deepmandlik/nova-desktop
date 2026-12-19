"""Entry point: `python -m nova_engine --port 8765`. The Electron app starts this with a random port and token."""

from __future__ import annotations

import argparse
import os

import uvicorn

from .api import create_app


def main() -> None:
    import sys

    if len(sys.argv) > 1 and sys.argv[1] == "mcp":
        from .mcp_server import main as mcp_main

        mcp_main()
        return
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=int(os.environ.get("NOVA_PORT", 8765)))
    ap.add_argument("--db", default=os.environ.get("NOVA_DB"))
    ap.add_argument("--no-demo", action="store_true")
    a = ap.parse_args()
    os.environ["NOVA_ENGINE_URL"] = f"http://127.0.0.1:{a.port}"
    app = create_app(a.db, demo=not a.no_demo)
    app.state.write_discovery(os.environ["NOVA_ENGINE_URL"])
    uvicorn.run(app, host="127.0.0.1", port=a.port, log_level="warning")


if __name__ == "__main__":
    main()
