"""Run expensive diagnostics with process-group termination on timeout."""
import json
import os
import signal
import subprocess
import sys
from solar import unavailable

def run_isolated(script, path, timeout, env=None):
    child = subprocess.Popen([sys.executable, script, path], stdout=subprocess.PIPE,
                             stderr=subprocess.PIPE, text=True, start_new_session=True, env=env)
    try:
        stdout, _ = child.communicate(timeout=timeout)
        if child.returncode:
            return unavailable("upstream-error", "The detailed study could not be completed.")
        return json.loads(stdout)
    except subprocess.TimeoutExpired:
        os.killpg(child.pid, signal.SIGKILL)
        child.communicate()
        return unavailable("timeout", "The detailed study exceeded its time limit.")
    except ValueError:
        return unavailable("upstream-error", "The detailed study returned an invalid result.")
