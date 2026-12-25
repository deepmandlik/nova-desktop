# onnx-asr carries small sound files, and reads its own version, at run time.
from PyInstaller.utils.hooks import collect_data_files, copy_metadata

# PyInstaller spec: one-folder build so startup is fast. Run: pyinstaller nova-engine.spec
a = Analysis(["run_engine.py"], pathex=["."], hiddenimports=["uvicorn.logging", "uvicorn.loops.auto",
             "uvicorn.protocols.http.auto", "uvicorn.protocols.websockets.auto", "uvicorn.lifespan.on",
             "nova_engine.mcp_server", "nova_engine.brokers.alpaca", "nova_engine.brokers.ibkr",
             "onnx_asr"], datas=collect_data_files("onnx_asr") + copy_metadata("onnx-asr"))
pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, [], exclude_binaries=True, name="nova-engine", console=True)
coll = COLLECT(exe, a.binaries, a.datas, name="nova-engine")
