"""교재에서 대조한 문항·판본·도판 범위를 추출기와 로컬 빌드가 공유한다."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re


def reviewed_crops(cfg, stem):
    """문항 번호 → (책 순서, 원본 해시, PDF 쪽, 재단 범위). 여러 문항이 한 도판을 공유할 수 있다."""
    out = {}
    for di, book in enumerate([cfg, *cfg.get("extraPdfs", [])]):
        for row in book.get("reviewedCrops", {}).get(stem, []):
            digest = book.get("sha256", "")
            if not re.fullmatch(r"[0-9a-f]{64}", digest):
                raise ValueError(f"{stem} 교재 PDF 해시 누락")
            for pid in row["ids"]:
                if pid in out:
                    raise ValueError(f"{stem} {pid} 교재 도판 이중 지정")
                if di and not re.search(book["idPattern"], pid):
                    raise ValueError(f"{stem} {pid} 지정한 교재 판본과 번호 범위가 다름")
                out[pid] = (di, digest, row["page"], row["box"])
    return out


def _jpeg_bytes(image, html_path):
    if html_path is None:
        prefix = "data:image/jpeg;base64,"
        if not image.startswith(prefix):
            raise ValueError("교재 그림의 JPEG 데이터가 없음")
        return base64.b64decode(image[len(prefix):], validate=True)
    if not re.fullmatch(r"\.\./_assets/img/[0-9a-f]{16}\.jpg", image):
        raise ValueError("교재 그림의 로컬 파일 경로가 잘못됨")
    return (Path(html_path).parent / image).read_bytes()


def textbook_figure_issues(root, subject, stem, figures, *, html_path=None):
    """필수 도판이 누락되거나 다른 판·쪽·영역 또는 다른 이미지로 바뀐 경우를 찾는다."""
    if os.environ.get("SITE_TRACK", "").strip().lower() == "public":
        return []
    path = Path(root) / "data" / subject / "textbook-problem-figures.json"
    if not path.is_file() or not (Path(root) / "private").is_dir():
        return []
    label = f"{subject}/{stem} [교재 도판]"
    try:
        config = json.loads(path.read_text(encoding="utf-8"))
        crops = reviewed_crops(config, stem)
    except (OSError, KeyError, ValueError, TypeError) as exc:
        return [f"{label} {exc}"]
    ids = (figures or {}).get("ids") or {}
    entries = (figures or {}).get("figures") or {}
    issues = []
    # 기존 재작도가 사라져도 지정한 판과 다른 옛 JPEG 연결을 되살리지 않는다.
    for di, book in enumerate(config.get("extraPdfs", []), 1):
        if not book.get("prefer"):
            continue
        for pid, key in ids.items():
            if pid not in crops and re.search(book["idPattern"], pid):
                fig = entries.get(key) or {}
                if not fig.get("svg") and not (key.startswith(f"d{di}-") and fig.get("image")):
                    issues.append(f"{label} {pid} 지정한 교재 판본과 다른 그림")
    for pid, (_, book, page, box) in crops.items():
        fig = entries.get(ids.get(pid))
        if not fig:
            issues.append(f"{label} {pid} 필수 도판 누락")
        elif fig.get("svg") or fig.get("pdfSha256") != book or fig.get("page") != page or fig.get("box") != box:
            issues.append(f"{label} {pid} 교재 판본·쪽·재단 범위 불일치 (지정 PDF {page}쪽)")
        else:
            try:
                digest = hashlib.sha256(_jpeg_bytes(fig.get("image") or "", html_path)).hexdigest()
            except (OSError, ValueError) as exc:
                issues.append(f"{label} {pid} 그림을 읽을 수 없음 ({exc})")
                continue
            if digest != fig.get("imageSha256"):
                issues.append(f"{label} {pid} 추출 후 이미지 변경")
    return issues
