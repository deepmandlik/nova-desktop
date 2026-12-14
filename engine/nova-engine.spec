# PyInstaller spec: one-folder build so startup is fast. Run: pyinstaller nova-engine.spec
a = Analysis(["nova_engine/__main__.py"], pathex=["."], hiddenimports=["uvicorn.logging", "uvicorn.loops.auto",
             "uvicorn.protocols.http.auto", "uvicorn.protocols.websockets.auto", "uvicorn.lifespan.on",
             "nova_engine.mcp_server", "nova_engine.brokers.alpaca", "nova_engine.brokers.ibkr"])
pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, [], exclude_binaries=True, name="nova-engine", console=True)
coll = COLLECT(exe, a.binaries, a.datas, name="nova-engine")
