"""PyInstaller entry point (a package's __main__ can't use relative imports when frozen)."""

from nova_engine.__main__ import main

if __name__ == "__main__":
    main()
