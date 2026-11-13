"""Windows launcher: lets DataLoader worker processes work with the notebook-style ml/0X_*.py scripts.
Usage: python ml/run_local.py ml/01_disease_cnn.py   (settings via KM_* environment variables)"""
import runpy, sys

if __name__ == "__main__":
    runpy.run_path(sys.argv[1], run_name="km_script")