"""Read image bytes from stdin and return text and normalized geometry using RapidOCR (ONNXRuntime)."""
import contextlib
import json
from io import BytesIO
import sys

with contextlib.redirect_stdout(sys.stderr):
    import numpy as np
    from PIL import Image
    from rapidocr_onnxruntime import RapidOCR

    data = sys.stdin.buffer.read(8 * 1024 * 1024 + 1)
    if not data or len(data) > 8 * 1024 * 1024:
        raise ValueError('Invalid image size')

    with Image.open(BytesIO(data)) as img:
        if img.width * img.height > 20_000_000:
            raise ValueError('Image resolution exceeds limit')
        rgb = img.convert('RGB')
        scale = min(2.0, 1800.0 / max(1, rgb.width))
        if scale > 1.0:
            rgb = rgb.resize(
                (int(round(rgb.width * scale)), int(round(rgb.height * scale))),
                Image.Resampling.BICUBIC,
            )
        width, height = rgb.size
        image = np.array(rgb)

    engine = RapidOCR()
    raw_result, _ = engine(image)

lines = []
for entry in raw_result or []:
    box, text, score = entry[0], entry[1], entry[2]
    clean = (text or '').strip()
    if not clean:
        continue
    xs = [float(point[0]) / width for point in box]
    ys = [float(point[1]) / height for point in box]
    lines.append(
        dict(
            text=clean,
            x=sum(xs) / len(xs),
            y=sum(ys) / len(ys),
            left=min(xs),
            right=max(xs),
            top=min(ys),
            bottom=max(ys),
            score=float(score),
        )
    )

print(
    json.dumps(
        dict(
            text='\n'.join(line['text'] for line in lines),
            lines=lines,
            engine='rapidocr-onnx',
        ),
        ensure_ascii=False,
    )
)
