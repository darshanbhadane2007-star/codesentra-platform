"""Run in a trusted clone: python codesentra-run.py plan.json <trusted-image-id>.
Image needs tar, sh and pytest or vitest installed on PATH with project dependencies.
Only the tracked snapshot is sent. No host mounts, secrets or network.
"""
import json, re, subprocess, sys, time, uuid
from pathlib import Path


def command(files):
    if not files or any(not isinstance(f, str) or f.startswith(("/", "-")) or
                        ".." in f.split("/") or "\\" in f or "::" in f or "\0" in f for f in files):
        raise ValueError("Choose valid repository-relative test paths")
    if all(f.endswith(".py") for f in files):
        return ["python", "-m", "pytest", "-q", "-p", "no:cacheprovider", "--", *files]
    if all(re.search(r"\.[cm]?[jt]sx?$", f) for f in files):
        return ["vitest", "run", *["./"+f for f in files]]
    raise ValueError("Select only Python or only JS/TS tests per run")


def main(plan, image):
    if not re.fullmatch(r"sha256:[a-f0-9]{64}", image):
        raise ValueError("Supply an installed, trusted Docker image by immutable SHA256 ID")
    args = command(plan["files"])
    sha = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    if sha != plan["target"]:
        raise ValueError("Checkout the exact target commit before running")
    run = str(uuid.uuid4())
    name = "codesentra-"+run
    start = time.monotonic()
    result = dict(plan, runId=run, image=image, status="error")
    docker = ["docker","run","--rm","--pull=never","--name",name,"-i","--network=none",
              "--read-only","--cap-drop=ALL","--security-opt=no-new-privileges","--pids-limit=96",
              "--cpus=1","--memory=768m","--user=65534:65534","--tmpfs=/tmp:rw,nosuid,nodev,size=256m",
              "--env=HOME=/tmp","--entrypoint=/bin/sh",image,"-ec",
              'mkdir /tmp/source && cd /tmp/source && tar -xf - && exec "$@"',"runner",*args]
    print("Run",run,flush=True)
    try:
        with subprocess.Popen(["git","archive","--format=tar",sha],stdout=subprocess.PIPE) as archive:
            try:
                proc = subprocess.run(docker,stdin=archive.stdout,timeout=300)
                result.update(exitCode=proc.returncode)
                if archive.wait(timeout=5)==0:
                    result["status"] = {0:"passed",1:"failed"}.get(proc.returncode,"error")
            finally:
                archive.stdout.close()
                if archive.poll() is None:
                    archive.kill()
    except subprocess.TimeoutExpired:
        result["status"]="timeout"
    except KeyboardInterrupt:
        result["status"]="cancelled"
    finally:
        subprocess.run(["docker","rm","-f",name],capture_output=True,timeout=15)
        result["seconds"]=round(time.monotonic()-start,3)
        with open(name+".json","x") as output:
            json.dump(result,output)
        print(name+".json",result["status"])
    return 0 if result["status"]=="passed" else 1


if __name__ == "__main__":
    sys.exit(main(json.loads(Path(sys.argv[1]).read_text()),sys.argv[2]))
