"""Optional carport geometry study. Its snapshot is not annual generation."""
import json
import os
import shutil
import sys
import tempfile
from solar import unavailable
from isolated import run_isolated

def run_carport(geometry):
    if os.getenv("SOLAR_RADIANCE_ANALYSIS") != "true":
        return unavailable("not-configured", "Detailed carport analysis requires the Radiance worker. The annual bifacial estimate is still available.")
    try:
        import pyradiance
        from pathlib import Path
        root = Path(pyradiance.__file__).parent
        child_env = {**os.environ, "PATH":str(root / "bin") + os.pathsep + os.environ.get("PATH", ""), "RAYPATH":str(root / "lib"), "MPLCONFIGDIR":"/tmp/solar-matplotlib"}
    except ImportError:
        return unavailable("not-configured", "The detailed Radiance worker is not installed.")
    if not all(shutil.which(binary, path=child_env["PATH"]) for binary in ["rtrace", "oconv", "gendaylit"]):
        return unavailable("not-configured", "The Radiance executables are not installed.")
    with tempfile.TemporaryDirectory(prefix="solar-carport-") as folder:
        path = folder+"/geometry.json"
        with open(path, "w") as file:
            json.dump(geometry.model_dump(), file)
        return run_isolated(__file__, path, 30, env=child_env)

if __name__ == "__main__":
    import contextlib
    import numpy as np
    import bifacial_radiance
    with open(sys.argv[1]) as file:
        g = json.load(file)
    with contextlib.redirect_stdout(sys.stderr):
        # HPC mode keeps generated module definitions in this isolated study,
        # avoiding mutations of the installed package's shared registry.
        project = bifacial_radiance.RadianceObj("carport", path=os.path.dirname(sys.argv[1]), hpc=True)
        project.setGround(g["albedo"])
        module = project.makeModule(name="study-panel", x=1, y=g["rowWidthM"], xgap=0.1, ygap=0.1)
        scene = project.makeScene(module=module, sceneDict={"tilt":g["tiltDeg"],"pitch":g["rowPitchM"],
                                  "hub_height":g["rowHeightM"],"azimuth":g["azimuthDeg"],"nMods":3,"nRows":3})
        project.gendaylit2manual(dni=800, dhi=100, sunalt=60, sunaz=180)
        octfile = project.makeOct(project.getfilelist())
        analysis = bifacial_radiance.AnalysisObj(octfile, "carport")
        front, back = analysis.moduleAnalysis(scene, modWanted=2, rowWanted=2, sensorsy=5)
        analysis.analysis(octfile, "carport", front, back)
        front_mean, back_mean = float(np.mean(analysis.Wm2Front)), float(np.mean(analysis.Wm2Back))
    print(json.dumps({"status":"available","frontWm2":front_mean,"rearWm2":back_mean,
                      "modelVersion":"bifacial-radiance/"+bifacial_radiance.__version__,
                      "scope":"Illustrative 3D clear-sky snapshot: DNI 800 W/m², DHI 100 W/m², sun altitude 60°, azimuth 180°. Not annual energy or a site survey."}))
