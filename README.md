# Mechanical Engineering 28-Subject Interactive Study Platform (`mech-study-atlas`)

> **Live Demo (28-Subject Platform):** https://mech-study-atlas.vercel.app/  
> **Live Demo (3D Principle Atlas):** https://mech-study-atlas.vercel.app/3d-atlas.html  
> **Companion 3D Atlas Mirror:** https://github.com/khal1234/mech-3d-atlas

기계공학 학부 전 과정 **28개 과목 · 366개 단원 JSON(v2.6)** 공개 열람·빌드·검증 미러입니다. 교재와 강의 자료를 참고한 내용이 포함되어 있으며, 자체 저작분과 제3자 자료의 구분 및 권리 안내는 [LICENSES.txt](LICENSES.txt)를 따릅니다.

---

## 주요 아키텍처 (Stage 3 v2.6)

- **3모드 역할 분리 학습 뷰어 (`site/template/src_v26/`):**
  1. **1 📖 강의·이해:** 좌측 고정 벡터 칠판 도해(`612px+`) + 우측 스크롤 연동 `beats` 산문 + 펼친 예제 가이드
  2. **2 ⚡ 문제 훈련:** 첫 수 잡기(`firstMove`) + 조건(`given`)/목표(`goal` `?`) 분리 개략도 + 단계별 빈칸 훈련 + 3종 고변별 평가(확신도 결합 대칭 `O/X`, 내시 균형 `<보기>` MTF/5지선다, 3층 원자 명제 서술형)
  3. **3 ⏱ 핵심 복원:** 핵심 명제·도판 기반 백지 복원 시트
- **전 28과목 2축 총정리 (`ch90.json`) & 공학 시니어 렌즈:**
  - 장 순서 전개(1축)와 장을 관통하는 통합 물리 원리 도해(2축) + 핵심 20%/위임 80%/현장 붕괴 3지점 정리
- **망각곡선 약점 복습 (`sr.html`):**
  - 순수 클라이언트 JS **FSRS-6** 스케줄러 + 시험 직전 **D-day 예상 기억률 순 벼락치기** 모드 + 과목 횡단 개념 색인 연동(`localStorage` 전용, 서버 미전송)
- **방문자 / 개인 학습 모드 분리:**
  - 공개 홈 화면은 방문자용 `통합 목차 · 3D 원리 도감` 중심으로 깔끔하게 제공하고, 개인용 복습 대시보드·약점 복습·진도 백업 도구는 별도 전환 코드로 분리
- **클린룸(Clean-Room) 공개 필터:**
  - 원서 교재풀이(`교재풀이/sol-*.json`), 원서/강의 래스터 이미지(`private/`), 출판사 물성표(`moran.json`), 공개 제한 문항(`공개-제한.json` 대상), 개인/학교 식별자 제외
  - 자체 작도 도판은 순수 벡터 SVG(`checks_svg` 통과), 열역학 상태량표·습공기선도는 **IAPWS-95 / Hyland-Wexler 상태식 직접 수치 계산표** 수록 (제3자 자료 구분 고지는 [LICENSES.txt](LICENSES.txt) 참조)

---

## 로컬 검증 및 빌드

사전 요구사항: Python 3.10+, Node.js 18+ (KaTeX 수식 사전 컴파일용)

```bash
# 1. 오프라인 클린룸 · 개인정보 · 스키마 · SVG · 심리측정 무결성 검증
python tools/scan_private.py .
python tools/verify_cleanroom.py

# 2. Python · KaTeX 수식 컴파일러 의존성 설치 (최초 1회)
python -m pip install -r requirements.txt
cd tools/v2 && npm install && cd ../..

# 3. 단일 장 또는 공개판 전체 번들 빌드
OPEN_PUBLIC=1 REVIEW_HIGHLIGHTS=0 python tools/build_site.py --only="고체역학/ch01"
python tools/deploy_all.py --open-public
```

---

## 디렉터리 구조

| 경로 | 역할 |
|---|---|
| `data/<과목>/` | 28개 과목 v2.6 정화 단원 JSON(`chNN.json`), `index.json`, IAPWS-95/Hyland-Wexler/SI/IEC 계산·표준 표 |
| `site/template/` | v2.6 3모드 뷰어(`src_v26/`), 인터랙티브 위젯 엔진(`src/widgets.js`), 통합 목차·약점 복습(`sr.template.html`) 템플릿 |
| `site/fonts/` | `Jeongri Sans` / `Jeongri Serif` 경량화 웹폰트 및 SIL OFL 1.1 전문(`OFL-*.txt`) |
| `tools/` | 정적 사이트 빌더(`build_site.py`), 공개 클린룸 번들러(`deploy_all.py`), 개인정보 스캐너(`scan_private.py`), 클린룸 CI 검증기(`verify_cleanroom.py`), `buildlib/`(렌더·SVG·심리측정·FSRS-6) |
| `tools/v2/` | KaTeX 수식 컴파일러(`mathc.py`, `macros.json`, `katex_check.mjs`) |

---

## 라이선스 및 이용 조건 (CC BY-NC-SA 4.0 · 비상업 공유)

- **자체 제작 코드·학습 원고·SVG 도판·위젯:** [Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0)](LICENSE)
  - **자유롭게 사용·수정·공유 가능:** 학습, 연구, 개인 프로젝트, 동아리·비영리 교육, 기능 개선 등 **비상업적 목적**이라면 출처를 표시하고 누구나 무료로 이용·수정·재배포할 수 있습니다.
  - **유료화·상업적 이용 금지 (NC):** 본 자료나 코드를 유료 강의·전자책·구독·유료 앱·상업 교재 등 영리 목적으로 활용할 수 없습니다.
  - **동일조건변경허락 (SA):** 수정·개선한 결과물을 배포할 때도 누구나 무료·비상업으로 쓸 수 있도록 동일한 CC BY-NC-SA 4.0 조건을 유지해야 합니다.
- **서드파티 구성요소 (원저작권자 라이선스 별도 유지):** 내장 웹폰트(`Jeongri Sans` · `Jeongri Serif`, SIL OFL 1.1), KaTeX(MIT), 공학 물성표·표준 기호 출처 상세 고지는 [LICENSES.txt](LICENSES.txt)를 참조하세요.
- 3D 원리 도감(13과목 · 97장면 · 200모형)의 독립 소스 및 9종 물리·기구학 검증 스위트는 동반 저장소 [`khal1234/mech-3d-atlas`](https://github.com/khal1234/mech-3d-atlas)에 공개되어 있습니다.
