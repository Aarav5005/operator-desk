"""Recheck an unchanged PDF against cached raw model output and rehearse in isolation."""
from test_pdf import *
for filename in sys.argv[1:]:
 src=Path(filename)
 folder=ROOT/'sessions'/hashlib.sha256(src.read_bytes()).hexdigest()[:16]
 report=json.loads((folder/'vision.json').read_text())
 replay(src,report,folder)
