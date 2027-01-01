"""조작형 위젯 `diagrams[].widget = {kind, params}` — 빌드 검사와 파이썬 기준 계산.

신설 2026-11-22(사용자 「적은 시간으로도 많은 내용을 잘 이해시키는게 목적」 · 「영상, 움짤말고도 … 새로운거」).
슬라이더로 값을 바꾸면 그림과 결과가 즉시 바뀐다. 그리는 쪽은 뷰어 `renderWidget`(템플릿) 이고,
여기는 ⑴ 선언 검사 ⑵ 같은 식의 파이썬 판(절대 규칙 4 — 뷰어 JS 결과를 이 값과 대조한다)을 맡는다.

- kind 는 닫힌 목록(`WIDGET_SPECS`)이다. 새 kind 는 여기 · 뷰어 `WIDGET_KINDS` · 회귀
  `test_widget_block_is_declared_and_checked` 를 같은 자리에서 늘린다(회귀가 두 목록이 같은지 잰다).
- 검사는 전 과목 기본 error(`is_strict_chapter(.., "widget_block")`) — `widget` 이 없는 삽화는 대상이 아니라 남의 빌드를 안 멈춘다.
- 못 보는 것: 위젯 화면이 읽기 쉬운가 · 슬라이더 조작 경로(브라우저에서 사람이 본다).
"""
import math

from .widget_steam import STEAM

# kind → {param: (최솟값, 최댓값)} — 모든 param 은 필수다(기본값을 뷰어가 지어내지 않는다).
# 범위의 근거: 그 장 문항이 쓰는 값보다 넉넉히 넓고, 그림 축척이 깨지지 않는 데까지(고른 값).
WIDGET_SPECS = {
    # 평면응력 모어원. 응력 MPa, θ 는 요소를 반시계로 돌린 각(도).
    "mohr-circle": {"sx": (-500, 500), "sy": (-500, 500), "txy": (-500, 500), "theta": (0, 180)},
    # 보 위 집중하중 — 핀 A(x=0) · 롤러 B(x=L) · 내민 길이 c(0 이면 단순보). L·c·a m, P kN, EI kN·m².
    #   0 ≤ a ≤ L + c. deflection 0 이면 처짐곡선을 안 그린다(처짐을 아직 안 배운 장).
    "beam-point-load": {"L": (0.5, 30), "c": (0, 20), "P": (0.1, 1000), "a": (0, 50), "EI": (1, 1e8),
                        "deflection": (0, 1)},
    # 직렬 RLC 계단 응답(커패시터 전압). R Ω, L mH, C µF, Rmax 는 R 슬라이더 끝값 Ω.
    "rlc-step": {"R": (0, 1e5), "L": (1e-3, 1e4), "C": (1e-3, 1e4), "Rmax": (1, 1e5)},
    # 직렬 RLC 주파수 응답. w = ω/ω_n(슬라이더), wmax 는 그 끝값.
    "rlc-freq": {"R": (0.01, 1e5), "L": (1e-3, 1e4), "C": (1e-3, 1e4), "w": (0.01, 10), "wmax": (0.5, 10)},
    # 온도 변화 봉 — 정정(한쪽 고정, 자유롭게 늘음 δ = αΔT·L) 대 부정정(양 끝 고정, σ = −EαΔT). alpha 10⁻⁶/°C, L mm, E GPa, dT °C.
    "thermal-bar": {"alpha": (0.1, 100), "L": (100, 1e5), "E": (1, 500), "dT": (0, 500), "dTmax": (1, 500)},
    # 냉공기표준 브레이턴 — 압력비 r → η = 1 − r^(−(k−1)/k), 정미 일(÷c_p, K)의 꼭짓점. T1 · T3 K.
    "brayton-pr": {"k": (1.05, 1.67), "T1": (200, 400), "T3": (600, 2200), "r": (1, 60), "rmax": (2, 60)},
    # 냉공기표준 오토 — 압축비 r → η = 1 − r^(1−k). T1 K.
    "otto-ratio": {"k": (1.05, 1.67), "T1": (200, 400), "r": (1, 30), "rmax": (2, 30)},
    # 관 마찰계수 — 층류 f = 64/Re, 난류 Colebrook(내재) · Haaland(외재). eD = ε/D, lre = log10(Re).
    "moody-friction": {"eD": (0, 0.05), "lre": (2.5, 8)},
    # 푸리에 부분합 — f(x) = 1 + x (−1<x<1, 주기 2) 의 N 항 합. Nmax 는 슬라이더 끝.
    "fourier-partial": {"N": (1, 200), "Nmax": (2, 200)},
    # 해의 존재 구간 — 직사각형 반폭 a, 반높이 b, |f| ≤ K 이면 α = min(a, b/K). Kmax 는 슬라이더 끝.
    "existence-cone": {"a": (0.1, 100), "b": (0.1, 100), "K": (0.1, 100), "Kmax": (0.2, 100)},
    # 이차형식 Q = a11 x1² + 2 a12 x1x2 + a22 x2² = q (양의 정부호). phi 는 새 축을 돌린 각(도).
    "quad-axes": {"a11": (0.1, 50), "a12": (-50, 50), "a22": (0.1, 50), "q": (0.1, 1000), "phi": (0, 180)},
    # 복소 사상 w = f(z) 의 z · w 두 평면(2026-11-23 visual-audit #11). f: 0 = z², 1 = z 의 켤레, 2 = e^z. x · y = z 평면 점(창 ±3),
    #   grid · arcs = 격자선 · 제1사분면 4분원을 처음부터 켜는가(0 · 1).
    "complex-map": {"f": (0, 2), "x": (-3, 3), "y": (-3, 3), "grid": (0, 1), "arcs": (0, 1)},
    # 열 공급의 엑서지 효율 ε = η·a_u/a_s, a = 1 − T₀/T (응용열역학 ch07 6절, 2026-11-23 visual-audit). Ts · Tu · T0 는 K, Tu 는 사용처 온도 —
    #   T0 < Tu ≤ Ts 여야 열이 공급원에서 사용처로 흐른다(아래 교차 검사). 범위는 본문 예제(1473 · 333 · 298 K)를 넉넉히 덮는 고른 값.
    "exergy-heat": {"Ts": (350, 2000), "Tu": (300, 1000), "eta": (0.5, 1), "T0": (250, 320)},
    # 반데르발스 등온선(환산 좌표) p_R = 8T_R/(3v_R−1) − 3/v_R² (응용열역학 ch11 1절). Tr = T/T_c, ideal · crit = 이상기체 등온선 · 임계등온선을 겹치는가(0 · 1).
    "vdw-isotherm": {"Tr": (0.8, 1.5), "ideal": (0, 1), "crit": (0, 1)},
    # 1 bar 습공기선도(응용열역학 ch12 6 · 7절, 2026-11-26 사용자 「제안대로」). T 건구 °C · phi 상대습도 % · proc 0 상태만 · 1 가열 · 2 냉각 제습 ·
    #   3 증발 냉각(φ 90 % 까지) · 4 외기와 1:1 혼합. dT 가열 폭 · Tc 냉각 코일 출구 · To · phio 외기 상태. 범위는 공조 문항 값을 덮는 고른 값.
    "psychro-chart": {"T": (0, 45), "phi": (5, 100), "proc": (0, 4), "dT": (1, 20), "Tc": (2, 25), "To": (0, 45), "phio": (5, 100)},
    # RC 완전응답 v(t) = V∞ + (V0 − V∞)e^(−t/τ), τ = R·C(전기전자 ch04 7절, 2026-11-23 visual-audit). R kΩ · C µF → τ 는 ms 가 아니라 s(×10⁻³).
    #   Rmax · Cmax 는 슬라이더 끝(슬라이더 시작은 끝의 1/100), tmax 는 가로축 길이(s) — 고정이라 τ 가 바뀌면 곡선이 실제로 빨라진다.
    "rc-response": {"R": (0.01, 1000), "Rmax": (1, 1000), "C": (0.01, 1000), "Cmax": (1, 1000), "V0": (0, 10), "Vinf": (0, 10), "tmax": (0.01, 100)},
    # BJT 스위치(전기전자 ch07 3절) — i_B = (v_in − Vγ)/R_B, 활성 i_C = β i_B, 포화 i_C = (V_CC − V_CE(sat))/R_C. 전류는 mA(V ÷ kΩ). vmax 는 v_in 슬라이더 끝.
    "bjt-switch": {"Vcc": (1, 24), "Rc": (0.1, 100), "Rb": (0.1, 1000), "beta": (10, 500), "Vg": (0.5, 0.9), "Vsat": (0.05, 0.5), "vin": (0, 24), "vmax": (1, 24)},
    # PWM → RC 저역통과(전기전자 ch10 2절) — 주기 T = 1. D 켜짐 비율, ratio = τ/T, n 은 그리는 주기 수(정수), Voh 는 HIGH 전압(V).
    "pwm-rc": {"D": (0, 1), "ratio": (0.1, 20), "ratiomax": (1, 20), "n": (2, 30), "Voh": (1, 12)},
    # 1차 저역통과 G = ω0/(ω0 + jω)(전기전자 ch16 2절) — w0 rad/s, lr = log10(ω/ω0) 슬라이더(−1 ~ 1), A 입력 진폭 V.
    "lpf-response": {"w0": (10, 1e5), "lr": (-1, 1), "A": (0.1, 100)},
    # 질량 · 스프링 · 댐퍼 주파수 응답 G = 1/(1 − r² + j2ζr)(전기전자 ch16 5절 · rlc-freq 와 같은 꼴, 이름만 M · c · k). ζ = c/(2√(Mk)), r = ω/ω_n.
    #   w 는 r 슬라이더, wmax 는 그 끝값, cmax 는 c 슬라이더 끝(시작은 끝의 1/100).
    "msd-freq": {"M": (0.01, 1e4), "k": (1, 1e6), "c": (0.01, 1e5), "cmax": (1, 1e5), "w": (0.01, 10), "wmax": (0.5, 10)},
    # 회전 원통의 포물면 수면(유체역학 ch03 6절) — R · h0 · H 는 m(처음 깊이 · 통 높이), w 는 ω rad/s, wmax 슬라이더 끝. g = 9.81.
    "rotating-paraboloid": {"R": (0.05, 5), "h0": (0.01, 5), "H": (0.02, 10), "w": (0, 100), "wmax": (1, 100)},
    # 직선 가속 탱크(유체역학 ch03 6절) — b 길이 · h 깊이 · H 높이 m, ax 는 진행(수평) 가속도 · az 는 수직 가속도(g + az > 0), axmax · azmax 는 슬라이더 끝.
    "accel-tank": {"b": (0.1, 20), "h": (0.05, 5), "H": (0.1, 10), "ax": (-20, 20), "axmax": (1, 20), "az": (-9, 20), "azmax": (1, 20)},
    # 응력 변환 곡선(응용고체역학 ch11 3절) — σx1(θ) · τx1y1(θ) 를 θ 0 ~ 180° 에 그린다. 응력 MPa, 범위는 mohr-circle 과 같다.
    "stress-sweep": {"sx": (-500, 500), "sy": (-500, 500), "txy": (-500, 500), "theta": (0, 180)},
    # 핀지지 이상 기둥의 시험 곡선 v = sin kx(응용고체역학 ch14 3절) — EI kN·m², L m, p = P ÷ P_cr 슬라이더, pmax 는 그 끝값(영점 n² 이 끝 안에 들어야 보인다).
    "column-modes": {"EI": (0.1, 1e8), "L": (0.1, 100), "p": (0, 10), "pmax": (1, 10)},
    # 공학수학 2 아홉(2026-11-23). 내적 — a = 〈x, y〉(끝점을 끎), b = 〈bx, by〉 고정. 좌표 ±4 가 그림 창이다.
    "dot-angle": {"x": (-4, 4), "y": (-4, 4), "bx": (-4, 4), "by": (-4, 4)},
    # 2×2 행렬식 = 열벡터 〈a, c〉 · 〈b, d〉 가 만드는 평행사변형의 부호 있는 넓이. 성분 ±5 면 꼭짓점이 ±10 이라 그림 창(±10)에 든다.
    "det-area": {"a": (-5, 5), "b": (-5, 5), "c": (-5, 5), "d": (-5, 5)},
    # 단위벡터 x = 〈cos φ, sin φ〉 와 Ax 가 한 직선인가. 성분 ±5 · φ 0 ~ 360°.
    "eigen-dir": {"a": (-5, 5), "b": (-5, 5), "c": (-5, 5), "d": (-5, 5), "phi": (0, 360)},
    # 네 점 (0,1) (1,2) (2,2) (3,4) 에 직선 y = ax + b 를 맞추는 제곱합 E. best 0·1 은 최소제곱 직선을 겹쳐 그릴지.
    "lsq-line": {"a": (-1, 3), "b": (-2, 4), "best": (0, 1)},
    # 방향도함수 — f = x²y + y 의 점 (x0, y0) 에서 방향 θ. 두 점 좌표는 등고선 창(±2, ±3)에 들어야 한다.
    "dir-deriv": {"x0": (-2, 2), "y0": (-3, 3), "th": (0, 360)},
    # 2차원 장 네 가지(f 0 ~ 3 = 〈x,y〉 〈−y,x〉 〈y,0〉 〈x²,xy〉)의 div · curl, 상자 · 바람개비 중심 (x, y), tau 는 흐른 정도.
    "field-div-curl": {"f": (0, 3), "x": (-2, 2), "y": (-2, 2), "tau": (0, 1)},
    # 주기 2 사각파 강제 x″ + ω²x = f(t) 의 푸리에 항 — r = ω/π 가 슬라이더(정수면 n 항 공진).
    #   끝 9 는 뷰어 슬라이더 max 와 같다(2026-12-03 공수2 ch12 「4 → 9」 · 둘이 갈리면 슬라이더로 고른 값이 빌드에서 막힌다).
    "forced-resonance": {"r": (0, 9)},
    # 등비급수 부분합 S_N = Σ z^k (k < N) 의 복소평면 경로. z = x + iy.
    "geom-partial": {"x": (-1.6, 1.6), "y": (-1.6, 1.6), "N": (1, 30)},
    # 1/(1 + x²) 를 x = z0 에서 N 차 테일러로 — 수렴 반지름 √(1 + z0²) 가 ±i 까지의 거리.
    "taylor-radius": {"z0": (0, 2), "N": (0, 40)},
    # 자유단조 마찰언덕(기계공작법 ch14 2절) p(r) = σ_f·exp(2μ(r_o − r)/h), 부피 일정 r_o = r0·√(h0/h). r0 · h0 · h mm, sf MPa.
    #   h 는 슬라이더(h0 의 0.4 ~ 1배 — 아래 교차 검사), μ 는 0 ~ 0.3 슬라이더.
    "friction-hill": {"r0": (5, 200), "h0": (5, 200), "h": (2, 200), "mu": (0, 0.3), "sf": (10, 1000)},
    # 2배치(2026-11-23). 두 힘의 합력(고체역학 ch02 2절) — F1 · F2 N, theta 는 두 힘 사이각(도). R = √(F1² + F2² + 2F1F2cosθ).
    "vector-sum": {"F1": (1, 1000), "F2": (1, 1000), "theta": (0, 180)},
    # 축을 돌린 단면 2차 모멘트(고체역학 ch05 7절) — Ix · Iy · Ixy 는 같은 단위(본문은 10⁶ mm⁴), theta 는 x 축에서 반시계로 돌린 각(도). Ix·Iy ≥ Ixy² 여야 실제 단면이다.
    "inertia-rotate": {"Ix": (0.01, 1e4), "Iy": (0.01, 1e4), "Ixy": (-1e4, 1e4), "theta": (0, 180)},
    # 단순지지보 세 하중(고체역학 ch06 7절) — type 0 집중 P(kN) · 1 분포 w(kN/m, a 부터 B 까지) · 2 집중 모멘트 M0(kN·m, 시계 방향), a 는 하중 자리(m).
    "beam-load-types": {"L": (0.5, 30), "P": (0.1, 1000), "w": (0.1, 1000), "M0": (0.1, 10000), "type": (0, 2), "a": (0.05, 27)},
    # 동역학 위젯 넷(2026-11-23). a–t 막대(ch12 4절) — T 는 총 시간(s)을 네 등분, v0 m/s, a1..a4 는 구간별 일정 가속도(m/s², 슬라이더 끝 ±10).
    "at-bars": {"T": (0.5, 100), "v0": (-100, 100), "a1": (-10, 10), "a2": (-10, 10), "a3": (-10, 10), "a4": (-10, 10)},
    # 접선 · 법선 가속도(ch12 8절) — v m/s, at = dv/dt m/s², rho 곡률반지름 m.
    "nt-accel": {"v": (0, 30), "at": (-10, 10), "rho": (2, 100)},
    # 극좌표 가속도 항(ch12 9절) — r m, rd = ṙ m/s, rdd = r̈ m/s², wd = θ̇ rad/s, wdd = θ̈ rad/s².
    "polar-terms": {"r": (0.2, 3), "rd": (-3, 3), "rdd": (-5, 5), "wd": (-5, 5), "wdd": (-5, 5)},
    # 급제동 대차(ch17 6절) — m kg, dA · dB 는 질량중심에서 뒷바퀴 A · 앞바퀴 B 까지(m), h 는 G 높이(m), a 감속도, amax 는 그림 오른쪽 끝(m/s²).
    "brake-cart": {"m": (1, 1e5), "dA": (0.05, 5), "dB": (0.05, 5), "h": (0.05, 3), "a": (0, 50), "amax": (1, 50)},
    # 공학수학 1 위젯 새 종류 넷(2026-11-23). 오일러 꺾은선(ch01 2절) — h 보폭, xend 끝 x. 정답 y' = x + y, y(0) = 1 은 뷰어에 고정.
    "euler-steps": {"h": (0.05, 1), "xend": (0.5, 3)},
    # 상수계수 근과 해곡선(ch02 3절) — y'' + a y' + b y = 0. 슬라이더 끝 a ±5, b −5 ~ 10 에서 근의 크기가 6.5 안(그림 창).
    "const-roots": {"a": (-5, 5), "b": (-5, 10)},
    # p-q 평면(ch04 5절) — p = 대각합, q = 행렬식. 슬라이더 끝 p ±5, q −4 ~ 8.
    "pq-plane": {"p": (-5, 5), "q": (-4, 8)},
    # 합성곱 미끄러짐(ch06 5절) — pair 0 sin * sin, 1 은 1 * sin, 2 는 exp(−τ) * sin. t 는 0 ~ 10.
    "convolution-slide": {"pair": (0, 2), "t": (0, 10)},
    # 2026-11-23 2배치 열역학 · 기계재료 · 응용열역학 위젯 11종. 끝값은 뷰어 WIDGET_KINDS 의 슬라이더 끝과 같다.
    # 상변화 가열(열역학 ch03 3절) — ip 는 압력 목록 WG_PH_P 의 번호(0 ~ 8: 10 · 50 · 100 · 200 · 500 · 1000 · 2000 · 5000 · 10000 kPa), q 는 20 °C 포화액에서 넣은 열(kJ/kg).
    "phase-heating": {"ip": (0, 8), "q": (0, 3000)},
    # 이상 랭킨 T-s(응용열역학 ch08 3절) — ib 보일러 압력 번호(1 · 2 · 4 · 6 · 8 · 10 MPa), ic 응축기 압력 번호(10 · 50 · 100 · 200 kPa), T1 터빈 입구 온도(°C).
    "rankine-ts": {"ib": (0, 5), "ic": (0, 3), "T1": (200, 600)},
    # 폴리트로픽 경계일(열역학 ch04 1절) — n 지수, V2 나중 부피(m³). 처음 상태 V1 = 0.1 m³ · P1 = 500 kPa 는 뷰어에 고정.
    "poly-work": {"n": (0, 2), "V2": (0.02, 0.5)},
    # 두 단 압축 중간압력(열역학 ch08 2절) — Px kPa. P1 = 100 · P2 = 900 kPa · 공기는 뷰어에 고정.
    "two-stage-work": {"Px": (100, 900)},
    # 밀러지수(기계재료 ch03 11절) — 정수 h k l ∈ [−2, 2], 모두 0 은 면이 없어 안 받는다.
    "miller-plane": {"h": (-2, 2), "k": (-2, 2), "l": (-2, 2)},
    # 평형 공공 분율(기계재료 ch05 3절) — T K, Qv eV.
    "vacancy-arrhenius": {"T": (300, 1300), "Qv": (0.5, 1.5)},
    # 분해 전단 응력(기계재료 ch08 5절) — φ λ 도, σ MPa.
    "resolved-shear": {"phi": (0, 90), "lam": (0, 90), "sig": (0, 200)},
    # Cu–Ni 지렛대(기계재료 ch10 8절) — c0 wt% Ni, T °C.
    "cuni-lever": {"c0": (0, 100), "T": (1000, 1500)},
    # Pb–Sn 조성 · 온도(기계재료 ch10 12절) — c wt% Sn, T °C.
    "pbsn-eutectic": {"c": (0, 100), "T": (20, 350)},
    # 핵생성 ΔG–r(기계재료 ch11 3절) — dT 과냉도 K.
    "nucleation": {"dT": (50, 200)},
    # 연속 냉각(기계재료 ch11 12절) — lr = log10(727 → 450 °C 평균 냉각 속도, °C/s).
    "cct-cooling": {"lr": (-1.2, 3)},
    # 공석강 등온 변태도 위의 유지(기계재료 ch11 7절) — Th °C 유지 온도, lt = log10(유지 시간 s).
    "ttt-hold": {"Th": (130, 670), "lt": (-0.9, 5)},
    # 3배치(2026-12-03, 조사 원형 vizres/try 이식). 끝값은 뷰어 WIDGET_KINDS 슬라이더와 같다(교차 검사는 widget_problems).
    # 극점 끌기 — 위쪽 극점 −sigma + j·wd(rad/s), w 시험 주파수, pmax 는 s 평면 축 끝(극점 슬라이더 끝), wmax 는 w 슬라이더 끝.
    "pole-drag": {"sigma": (0.001, 1000), "wd": (0.001, 1000), "w": (0, 1e4), "pmax": (0.1, 1000), "wmax": (0.1, 1e4)},
    # 2자유도 모드 · 맥놀이 — 두 질량 m kg, 바깥 스프링 k, 가운데 k2(N/m), k2max 슬라이더 끝, t 는 창 대비 시각(0 ~ 1).
    "two-mass-modes": {"m": (0.01, 1e4), "k": (1, 1e7), "k2": (0.01, 1e7), "k2max": (1, 1e7), "t": (0, 1)},
    # 미끄러지며 구르는 바퀴 — R m, vC 중심 속도 m/s, s 미끄럼 비율, acc 접점 가속도 화살 켬(0 · 1).
    "rolling-slip-ic": {"R": (0.01, 10), "vC": (0.01, 100), "s": (-0.6, 1), "acc": (0, 1)},
    # 세 겹 벽 — 두께 mm, 열전도도 W/m·K, 양쪽 표면 온도 °C.
    "composite-wall": {"L1": (5, 300), "k1": (0.02, 5), "L2": (5, 300), "k2": (0.02, 5), "L3": (5, 300), "k3": (0.02, 5), "Th": (-100, 1500), "Tc": (-100, 1500)},
    # 증기 영역 고르기 — lp = log10(P kPa) 10 kPa ~ 20 MPa, lv = log10(v m³/kg).
    "steam-region": {"lp": (1, 4.3), "lv": (-3.3, 2.3)},
    # 아인슈타인 고체 둘 — 진동자 수 NA · NB, 알갱이 q, 지금 A 몫 qA(정수).
    "einstein-solid": {"NA": (1, 60), "NB": (1, 60), "q": (1, 80), "qA": (0, 80)},
    # 반복법 두 직선 — a11 x1 + a12 x2 = b1, a21 x1 + a22 x2 = b2, method 0 가우스-자이델 · 1 야코비, order 1 은 식 맞바꿈, k 반복 수.
    "jacobi-gs-lines": {"a11": (-100, 100), "a12": (-100, 100), "b1": (-1000, 1000), "a21": (-100, 100), "a22": (-100, 100), "b2": (-1000, 1000),
                        "method": (0, 1), "order": (0, 1), "k": (0, 12)},
    # 앨리어싱 — fs 표본화율 · f 신호(Hz), fsmax · fmax 슬라이더 끝(fs 슬라이더 시작은 fsmax/200).
    "aliasing-fold": {"fs": (0.01, 1e6), "f": (0.001, 3e6), "fsmax": (1, 1e6), "fmax": (1, 3e6)},
    # 수치미분 h — le = log10 h. f = x³, x = 1 은 뷰어에 고정.
    "diff-step-h": {"le": (-16, 0)},
    # 공정능력 — 평균 mu, 표준편차 sg, 규격 lsl · usl(같은 단위).
    "cpk-centering": {"mu": (-1e6, 1e6), "sg": (1e-6, 1e6), "lsl": (-1e6, 1e6), "usl": (-1e6, 1e6)},
    # 네킹(Considère) — 경화 지수 n, 강도 계수 K MPa, 공학 변형률 e.
    "necking-considere": {"n": (0.05, 0.5), "K": (100, 2000), "e": (0.005, 0.5)},
    # 정적 인장 시험기 ↔ 응력-변형률 곡선 실시간 연동(기계재료 ch07 1절) — 초기 공학 변형률 initialStrain.
    "tensile-necking-sync": {"initialStrain": (0.0, 0.36)},
    # 파단 동역학 3종 대조(기계재료 ch09 1절) — mode 0 열가소성 잔금(섬유 순차 파단) · 1 열경화성/세라믹 취성(즉각 벽개) · 2 연성 금속(네킹·동공·45° 전단), u 변위 진행도(0~1 비가역 1회 재생).
    "fracture-snap-compare": {"mode": (0, 2), "u": (0.0, 1.0)},
    # 테일러 공구수명 — V m/min, n, C, 기준 속도 Vref, V 슬라이더 끝 Vmax(시작 Vmax/10, C 슬라이더 Vmax/4 ~ 4Vmax).
    "taylor-tool-life": {"V": (0.1, 1e4), "n": (0.1, 0.9), "C": (0.1, 1e5), "Vref": (0.1, 1e4), "Vmax": (1, 1e4)},
    # 파손 경계 + 모어원 — 평면응력 MPa, Sy 항복강도, smax 는 세 응력 슬라이더 끝(±).
    "failure-envelope": {"sx": (-3000, 3000), "sy": (-3000, 3000), "txy": (-3000, 3000), "Sy": (10, 3000), "smax": (10, 3000)},
    # 볼트 이음 — 강성 kb · km(MN/m, 슬라이더 kmax/60 ~ kmax), 초기하중 Fi · 외력 P kN(Fi 는 Pmax/2 까지).
    "bolt-joint": {"kb": (1, 1e5), "km": (1, 1e5), "kmax": (10, 1e5), "Fi": (0, 1e4), "P": (0, 2e4), "Pmax": (1, 2e4)},
    # 얇은 원통 압력용기 — r · t mm, p MPa, ta 허용 전단 MPa.
    "pressure-vessel": {"r": (10, 1000), "t": (0.5, 100), "p": (0.5, 50), "ta": (1, 2000)},
    # 4배치(2026-12-03 fa_template2). 끝값은 뷰어 WIDGET_KINDS 슬라이더와 같다.
    # 유선 · 유적선 · 유맥선 — v = A sin(2π(x/6 − t/4)) m/s 의 진폭 A, 시각 t s(u = 2 m/s · 출발점 (1, 0) 은 뷰어 고정).
    "three-lines": {"A": (0, 1.4), "t": (0, 12)},
    # 수렴-발산 노즐 — 배압비 pb = p_b/p₀, 출구 면적비 Ae = A_e/A_t(k 1.4 · 입구 3 은 뷰어 고정).
    "choked-nozzle": {"pb": (0.02, 0.999), "Ae": (1.2, 4)},
    # 구 항력 위기 — lr = log10 Re, golf 0 매끈한 구 · 1 골프공(교재 그림 9.27 판독 점열).
    "sphere-drag": {"lr": (4.36, 6.6), "golf": (0, 1)},
    # 쿠에트 + 압력구배 — U m/s(슬라이더 Umax/20 ~ Umax), dpdx kPa/m(±dpmax), b mm, mu Pa·s.
    "couette-flow": {"U": (0.001, 100), "Umax": (0.01, 100), "dpdx": (-1e5, 1e5), "dpmax": (0.01, 1e5), "b": (0.01, 100), "mu": (1e-5, 100)},
    # 마하콘 — 마하수.
    "mach-cone": {"Ma": (0.2, 4)},
    # 단열 끝단 원형 핀 — L mm(슬라이더 Lmax/20 ~ Lmax), h W/m²K, k W/mK, D mm, tb 밑동 초과온도 K.
    "fin-profile": {"L": (0.1, 2000), "Lmax": (1, 2000), "h": (5, 500), "k": (10, 400), "D": (0.1, 100), "tb": (1, 1000)},
    # Pr 과 두 경계층 — lpr = log10 Pr.
    "prandtl-layers": {"lpr": (-2, 3)},
    # 페이저 둘의 합 — 진폭 A · B, 위상 th1 · th2 도, wt = ωt 도.
    "phasor-rotate": {"A": (0, 20), "th1": (-180, 180), "B": (0, 20), "th2": (-180, 180), "wt": (0, 360)},
    # 테브난 등가 + 부하 — Vth V, Rth Ω(RLmax/40 ~ RLmax/2), RL Ω(RLmax/100 ~ RLmax).
    "thevenin-load": {"Vth": (0.1, 1000), "Rth": (0.001, 1e6), "RL": (0.001, 1e6), "RLmax": (0.1, 1e6)},
    # 구멍을 넘는 경로 변형(공학수학 2 ch18, 2026-12-03 fa_template3) — 경로 축척 s(타원 반축 2.6s · 1.7s), 구멍 z0 = x + iy.
    "moving-hole": {"s": (0.15, 1), "x": (-3, 3), "y": (-3, 3)},
    # 5배치 Phase 0-B(2026-12-07) — 유체역학 ch08 · 기계공작법 ch24 「예측 → 공개」 위젯 3종.
    # 병렬 배관 유량 분배(유체역학 ch08 8.7절) — D1·D2 cm, L1·L2 m, f1·f2 Darcy 마찰계수, K1 가지 1 밸브 손실계수, Q 총 유량 L/s.
    "parallel-pipes": {"D1": (1, 50), "D2": (1, 50), "L1": (10, 500), "L2": (10, 500),
                       "f1": (0.008, 0.1), "f2": (0.008, 0.1), "K1": (0, 50), "Q": (0.5, 500)},
    # 평밀링 상향 vs 하향 절삭(기계공작법 ch24 24.2.1절, 평밀링 기하 관계식) — mode 0 상향 · 1 하향, D·d mm(d ≤ D/2), f mm/tooth, u 0~1.
    "milling-mode": {"mode": (0, 1), "D": (20, 200), "d": (1, 100), "f": (0.05, 0.8), "u": (0, 1)},
    # 밀링 진입 거리 l_c 기하와 절삭시간(기계공작법 ch24 24.2.1~24.2.2절) — mode 0 평밀링 · 1 정면 중심 · 2 정면 편심, D·cut·L mm, vf mm/min.
    "milling-approach": {"mode": (0, 2), "D": (20, 200), "cut": (1, 200), "L": (50, 500), "vf": (50, 1200)},
}


def wg_step(span):
    """뷰어 wgStep — 슬라이더 눈금 = span/100 아래의 10 거듭제곱."""
    return 10 ** math.floor(math.log10(span / 100))

FH_MU_MAX = 0.3     # friction-hill μ 슬라이더 끝 — 뷰어 WG_FH_MU 와 같은 값(그 위에서는 e^x 가 너무 커서 곡선이 한 점으로 눌린다)
FH_H_MIN = 0.4      # friction-hill h 슬라이더 끝 = h0 의 0.4 배 — 뷰어 WG_FH_HMIN 과 같은 값

G_STD = 9.81   # 유체역학 두 위젯의 g(m/s²) — 뷰어 WG_G 와 같은 값


def _num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def widget_problems(widget):
    """선언 하나의 결함 문구 목록. 빈 목록이면 통과."""
    if not isinstance(widget, dict):
        return ["widget 은 {kind, params} 객체여야 한다"]
    extra = sorted(set(widget) - {"kind", "params", "caption"})
    out = ["모르는 키 " + ", ".join(extra)] if extra else []
    kind = widget.get("kind")
    spec = WIDGET_SPECS.get(kind)
    if spec is None:
        return out + ["모르는 kind '%s' — 닫힌 목록: %s" % (kind, ", ".join(sorted(WIDGET_SPECS)))]
    params = widget.get("params")
    if not isinstance(params, dict):
        return out + ["params 가 객체가 아니다"]
    for key in sorted(set(params) - set(spec)):
        out.append("%s: 모르는 param '%s'" % (kind, key))
    for key, (lo, hi) in spec.items():
        if key not in params:
            out.append("%s: param '%s' 가 없다" % (kind, key))
        elif not _num(params[key]):
            out.append("%s: param '%s' 가 수가 아니다 — %r" % (kind, key, params[key]))
        elif not lo <= params[key] <= hi:
            out.append("%s: param '%s'=%s 가 범위 [%s, %s] 밖" % (kind, key, params[key], lo, hi))
    if out:
        return out
    if kind == "beam-point-load":
        if not 0 <= params["a"] <= params["L"] + params["c"]:
            out.append("beam-point-load: a=%s 는 0 ≤ a ≤ L + c(%s) 이어야 한다" % (params["a"], params["L"] + params["c"]))
        if params["deflection"] not in (0, 1):
            out.append("beam-point-load: deflection 은 0 또는 1")
    if kind == "rlc-step" and params["R"] > params["Rmax"]:
        out.append("rlc-step: R=%s 가 슬라이더 끝 Rmax=%s 보다 크다" % (params["R"], params["Rmax"]))
    if kind == "rlc-freq" and params["w"] > params["wmax"]:
        out.append("rlc-freq: w=%s 가 슬라이더 끝 wmax=%s 보다 크다" % (params["w"], params["wmax"]))
    if kind == "thermal-bar" and params["dT"] > params["dTmax"]:
        out.append("thermal-bar: dT=%s 가 슬라이더 끝 dTmax=%s 보다 크다" % (params["dT"], params["dTmax"]))
    if kind in ("brayton-pr", "otto-ratio") and params["r"] > params["rmax"]:
        out.append("%s: r=%s 가 슬라이더 끝 rmax=%s 보다 크다" % (kind, params["r"], params["rmax"]))
    if kind == "fourier-partial" and (params["N"] > params["Nmax"] or params["N"] != int(params["N"])):
        out.append("fourier-partial: N=%s 는 정수이고 슬라이더 끝 Nmax=%s 이하여야 한다" % (params["N"], params["Nmax"]))
    if kind == "existence-cone" and params["K"] > params["Kmax"]:
        out.append("existence-cone: K=%s 가 슬라이더 끝 Kmax=%s 보다 크다" % (params["K"], params["Kmax"]))
    if kind == "quad-axes" and params["a11"] * params["a22"] <= params["a12"] ** 2:
        out.append("quad-axes: 양의 정부호가 아니다(a11·a22 > a12² 여야 타원) — 쌍곡선은 그리지 않는다")
    if kind == "complex-map":
        for key in ("f", "grid", "arcs"):
            if params[key] != int(params[key]):
                out.append("complex-map: %s=%s 는 정수(f 0·1·2, grid·arcs 0·1)여야 한다" % (key, params[key]))
    if kind == "exergy-heat" and not params["T0"] < params["Tu"] <= params["Ts"]:
        out.append("exergy-heat: T0 < Tu ≤ Ts 여야 한다(T0=%s, Tu=%s, Ts=%s)" % (params["T0"], params["Tu"], params["Ts"]))
    if kind == "vdw-isotherm":
        for key in ("ideal", "crit"):
            if params[key] != int(params[key]):
                out.append("vdw-isotherm: %s=%s 는 0 또는 1" % (key, params[key]))
    if kind == "rc-response":
        for k, kmax in (("R", "Rmax"), ("C", "Cmax")):
            if not params[kmax] / 100 <= params[k] <= params[kmax]:
                out.append("rc-response: %s=%s 가 슬라이더 구간 [%s, %s] 밖" % (k, params[k], params[kmax] / 100, params[kmax]))
    if kind == "bjt-switch" and params["vin"] > params["vmax"]:
        out.append("bjt-switch: vin=%s 가 슬라이더 끝 vmax=%s 보다 크다" % (params["vin"], params["vmax"]))
    if kind == "pwm-rc":
        if params["n"] != int(params["n"]):
            out.append("pwm-rc: n=%s 는 정수여야 한다" % params["n"])
        if params["ratio"] > params["ratiomax"]:
            out.append("pwm-rc: ratio=%s 가 슬라이더 끝 ratiomax=%s 보다 크다" % (params["ratio"], params["ratiomax"]))
    if kind == "msd-freq":
        if params["w"] > params["wmax"]:
            out.append("msd-freq: w=%s 가 슬라이더 끝 wmax=%s 보다 크다" % (params["w"], params["wmax"]))
        if not params["cmax"] / 100 <= params["c"] <= params["cmax"]:
            out.append("msd-freq: c=%s 가 슬라이더 구간 [%s, %s] 밖" % (params["c"], params["cmax"] / 100, params["cmax"]))
    if kind == "rotating-paraboloid":
        if params["w"] > params["wmax"]:
            out.append("rotating-paraboloid: w=%s 가 슬라이더 끝 wmax=%s 보다 크다" % (params["w"], params["wmax"]))
        if params["h0"] >= params["H"]:
            out.append("rotating-paraboloid: 처음 깊이 h0=%s 는 통 높이 H=%s 보다 작아야 한다" % (params["h0"], params["H"]))
    if kind == "accel-tank":
        if params["h"] >= params["H"]:
            out.append("accel-tank: 깊이 h=%s 는 통 높이 H=%s 보다 작아야 한다" % (params["h"], params["H"]))
        if abs(params["ax"]) > params["axmax"] or params["az"] > params["azmax"]:
            out.append("accel-tank: ax=%s · az=%s 가 슬라이더 끝(axmax=%s, azmax=%s) 밖" % (params["ax"], params["az"], params["axmax"], params["azmax"]))
    if kind == "column-modes" and params["p"] > params["pmax"]:
        out.append("column-modes: p=%s 가 슬라이더 끝 pmax=%s 보다 크다" % (params["p"], params["pmax"]))
    if kind == "dot-angle" and math.hypot(params["bx"], params["by"]) < 0.5:
        out.append("dot-angle: b 의 길이 %.3g 가 0.5 보다 작다(방향이 안 보인다)" % math.hypot(params["bx"], params["by"]))
    if kind == "field-div-curl" and params["f"] != int(params["f"]):
        out.append("field-div-curl: f=%s 는 정수(0 ~ 3)여야 한다" % params["f"])
    if kind == "geom-partial" and params["N"] != int(params["N"]):
        out.append("geom-partial: N=%s 는 정수여야 한다" % params["N"])
    if kind == "taylor-radius" and params["N"] != int(params["N"]):
        out.append("taylor-radius: N=%s 는 정수여야 한다" % params["N"])
    if kind == "lsq-line" and params["best"] != int(params["best"]):
        out.append("lsq-line: best=%s 는 0 또는 1" % params["best"])
    if kind == "friction-hill":
        if not FH_H_MIN * params["h0"] - 1e-9 <= params["h"] <= params["h0"]:
            out.append("friction-hill: h=%s 가 슬라이더 구간 [%s, %s](h0 의 %s ~ 1 배) 밖" % (params["h"], FH_H_MIN * params["h0"], params["h0"], FH_H_MIN))
        if params["h0"] > 1.45 * params["r0"]:   # 뷰어 그림 척도(원판 최대 반지름 = 창 반폭)에서 처음 높이가 압력 그림 아래 다이 자리(110 px)에 드는 한도
            out.append("friction-hill: h0=%s 가 r0=%s 의 1.45 배를 넘는다(그림 창에 처음 높이가 안 든다)" % (params["h0"], params["r0"]))
    if kind == "inertia-rotate" and params["Ix"] * params["Iy"] < params["Ixy"] ** 2:
        out.append("inertia-rotate: Ix·Iy 가 Ixy² 보다 작다 — 실제 단면에서는 Ix·Iy ≥ Ixy² 다")
    if kind == "beam-load-types":
        if params["type"] != int(params["type"]):
            out.append("beam-load-types: type=%s 는 정수(0 집중 · 1 분포 · 2 모멘트)여야 한다" % params["type"])
        if not 0.1 * params["L"] - 1e-9 <= params["a"] <= 0.9 * params["L"] + 1e-9:
            out.append("beam-load-types: a=%s 가 슬라이더 구간 [%s, %s](L 의 0.1 ~ 0.9 배) 밖" % (params["a"], 0.1 * params["L"], 0.9 * params["L"]))
    if kind == "brake-cart" and params["a"] > params["amax"]:
        out.append("brake-cart: a=%s 가 amax=%s 보다 크다 — 그림 오른쪽 끝 밖" % (params["a"], params["amax"]))
    if kind == "convolution-slide" and params["pair"] != int(params["pair"]):
        out.append("convolution-slide: pair=%s 는 정수(0 ~ 2)여야 한다" % params["pair"])
    if kind == "euler-steps" and params["h"] > params["xend"]:
        out.append("euler-steps: 보폭 h=%s 가 끝 x=%s 보다 크다 — 한 걸음도 못 간다" % (params["h"], params["xend"]))
    for key in {"phase-heating": ("ip",), "rankine-ts": ("ib", "ic"), "miller-plane": ("h", "k", "l")}.get(kind, ()):
        if params[key] != int(params[key]):
            out.append("%s: %s=%s 는 정수여야 한다" % (kind, key, params[key]))
    if kind == "miller-plane" and not out and params["h"] == params["k"] == params["l"] == 0:
        out.append("miller-plane: h = k = l = 0 은 면이 없다")
    out += _batch3_problems(kind, params)
    return out


def _batch3_problems(kind, p):
    """3배치 위젯(2026-12-03)의 교차 조건 — 슬라이더 끝 안 · 정수 칸 · 식이 정의되는가."""
    out = []
    if kind == "pole-drag":
        lo = wg_step(p["pmax"]) / 2
        for key in ("sigma", "wd"):
            if not lo - 1e-12 <= p[key] <= p["pmax"]:
                out.append("pole-drag: %s=%s 가 슬라이더 구간 [%s, pmax=%s] 밖" % (key, p[key], lo, p["pmax"]))
        if p["w"] > p["wmax"]:
            out.append("pole-drag: w=%s 가 슬라이더 끝 wmax=%s 보다 크다" % (p["w"], p["wmax"]))
    if kind == "two-mass-modes" and not p["k2max"] / 100 - 1e-12 <= p["k2"] <= p["k2max"]:
        out.append("two-mass-modes: k2=%s 가 슬라이더 구간 [%s, %s] 밖" % (p["k2"], p["k2max"] / 100, p["k2max"]))
    if kind == "rolling-slip-ic" and p["acc"] not in (0, 1):
        out.append("rolling-slip-ic: acc 는 0 또는 1")
    if kind == "composite-wall" and p["Th"] == p["Tc"]:
        out.append("composite-wall: Th = Tc 면 열이 흐르지 않는다")
    if kind == "einstein-solid":
        for key in ("NA", "NB", "q", "qA"):
            if p[key] != int(p[key]):
                out.append("einstein-solid: %s=%s 는 정수여야 한다" % (key, p[key]))
        if p["qA"] > p["q"]:
            out.append("einstein-solid: qA=%s 가 q=%s 보다 크다" % (p["qA"], p["q"]))
    if kind == "jacobi-gs-lines":
        for key in ("method", "order", "k"):
            if p[key] != int(p[key]):
                out.append("jacobi-gs-lines: %s=%s 는 정수여야 한다" % (key, p[key]))
        if 0 in (p["a11"], p["a12"], p["a21"], p["a22"]):
            out.append("jacobi-gs-lines: 계수 넷이 0 이 아니어야 두 순서 모두 풀 수 있고 직선이 기울어 보인다")
        elif abs(p["a11"] * p["a22"] - p["a12"] * p["a21"]) < 1e-12:
            out.append("jacobi-gs-lines: 행렬식 0 — 두 직선이 나란해 참값이 없다")
    if kind == "aliasing-fold":
        if not p["fsmax"] / 200 - 1e-12 <= p["fs"] <= p["fsmax"]:
            out.append("aliasing-fold: fs=%s 가 슬라이더 구간 [%s, %s] 밖" % (p["fs"], p["fsmax"] / 200, p["fsmax"]))
        if not wg_step(p["fmax"]) / 10 - 1e-12 <= p["f"] <= p["fmax"]:
            out.append("aliasing-fold: f=%s 가 슬라이더 구간 [%s, %s] 밖" % (p["f"], wg_step(p["fmax"]) / 10, p["fmax"]))
    if kind == "cpk-centering":
        w = p["usl"] - p["lsl"]
        if w <= 0:
            out.append("cpk-centering: usl 이 lsl 보다 커야 한다")
        else:
            if not p["lsl"] - 0.2 * w - 1e-9 <= p["mu"] <= p["usl"] + 0.2 * w + 1e-9:
                out.append("cpk-centering: mu=%s 가 슬라이더 구간 밖(규격 폭의 20 %% 바깥까지)" % p["mu"])
            if not w / 20 - 1e-9 <= p["sg"] <= w / 3 + 1e-9:
                out.append("cpk-centering: sg=%s 가 슬라이더 구간 [%s, %s] 밖" % (p["sg"], w / 20, w / 3))
    if kind == "taylor-tool-life":
        if not p["Vmax"] / 10 - 1e-9 <= p["V"] <= p["Vmax"]:
            out.append("taylor-tool-life: V=%s 가 슬라이더 구간 [%s, %s] 밖" % (p["V"], p["Vmax"] / 10, p["Vmax"]))
        if not p["Vmax"] / 4 - 1e-9 <= p["C"] <= 4 * p["Vmax"]:
            out.append("taylor-tool-life: C=%s 가 슬라이더 구간 [%s, %s] 밖" % (p["C"], p["Vmax"] / 4, 4 * p["Vmax"]))
    if kind == "failure-envelope" and max(abs(p["sx"]), abs(p["sy"]), abs(p["txy"])) > p["smax"]:
        out.append("failure-envelope: 응력이 슬라이더 끝 smax=%s 밖" % p["smax"])
    if kind == "bolt-joint":
        for key in ("kb", "km"):
            if not p["kmax"] / 60 - 1e-9 <= p[key] <= p["kmax"]:
                out.append("bolt-joint: %s=%s 가 슬라이더 구간 [%s, %s] 밖" % (key, p[key], p["kmax"] / 60, p["kmax"]))
        if p["Fi"] > p["Pmax"] / 2 or p["P"] > p["Pmax"]:
            out.append("bolt-joint: Fi ≤ Pmax/2 · P ≤ Pmax 여야 한다(Fi=%s, P=%s, Pmax=%s)" % (p["Fi"], p["P"], p["Pmax"]))
    return out + _batch4_problems(kind, p)


def _batch4_problems(kind, p):
    """4배치 위젯(2026-12-03 fa_template2)의 교차 조건 — 슬라이더 끝 안 · 정수 칸."""
    out = []
    def within(key, lo, hi):
        if not lo - 1e-9 * max(1, abs(lo)) <= p[key] <= hi + 1e-9 * max(1, abs(hi)):
            out.append("%s: %s=%s 가 슬라이더 구간 [%s, %s] 밖" % (kind, key, p[key], lo, hi))
    if kind == "sphere-drag" and p["golf"] not in (0, 1):
        out.append("sphere-drag: golf 는 0 또는 1")
    if kind == "couette-flow":
        within("U", p["Umax"] / 20, p["Umax"])
        within("dpdx", -p["dpmax"], p["dpmax"])
    if kind == "fin-profile":
        within("L", p["Lmax"] / 20, p["Lmax"])
    if kind == "thevenin-load":
        within("RL", p["RLmax"] / 100, p["RLmax"])
        within("Rth", p["RLmax"] / 40, p["RLmax"] / 2)
    if kind == "moving-hole" and moving_hole_state(p["s"], p["x"], p["y"])["on"]:
        out.append("moving-hole: 처음 구멍이 경로 위다(|ρ − 1| < %s) — 처음 화면에 값이 안 나온다" % HOLE_ON)
    if kind == "milling-mode":
        if p["mode"] not in (0, 1):
            out.append("milling-mode: mode 는 0(상향) 또는 1(하향)")
        if p["d"] > p["D"] / 2 + 1e-9:
            out.append("milling-mode: d=%s 가 반지름 D/2=%s 보다 크다" % (p["d"], p["D"] / 2))
    if kind == "milling-approach":
        if p["mode"] not in (0, 1, 2):
            out.append("milling-approach: mode 는 0(평밀링) · 1(정면 중심) · 2(정면 편심)")
        else:
            lim = p["D"] / 2 if p["mode"] == 0 else p["D"]
            if p["cut"] > lim + 1e-9:
                out.append("milling-approach: cut=%s 가 상한 %s 보다 크다" % (p["cut"], lim))
    return out


ENTRY_KEYS ={"id", "title", "anchorText", "rationale", "widget"}


def widget_issues(ch):
    """이론 절의 `widgets[]` 결함 — 선언 · 자리(anchorText) · id. 다른 컬렉션의 `widgets` 키도 자리 밖이라 막는다."""
    from .checks_content import resolve_anchor_text, split_paragraphs
    out, seen = [], set()
    for s in (ch.get("theory") or {}).get("sections") or []:
        items = s.get("widgets")
        if items is None:
            continue
        if not isinstance(items, list):
            out.append("%s [widgets]: 배열이 아니다" % s.get("id"))
            continue
        for i, it in enumerate(items):
            fid = str((it or {}).get("id") or "%s/widgets[%d]" % (s.get("id"), i)) if isinstance(it, dict) else "%s/widgets[%d]" % (s.get("id"), i)
            if not isinstance(it, dict):
                out.append(fid + " [widget]: 객체가 아니다")
                continue
            allowed = ENTRY_KEYS
            if str(ch.get("schemaVersion") or "").strip() == "2.6" and "tabLabel" in it:
                label = it["tabLabel"]
                if not isinstance(label, str) or not label.strip():
                    out.append(fid + " [widget]: tabLabel은 비어 있지 않은 문자열이어야 한다")
                allowed = ENTRY_KEYS | {"tabLabel"}
            for key in sorted(set(it) - allowed):
                out.append("%s [widget]: 모르는 키 '%s'" % (fid, key))
            if not str(it.get("id") or "").startswith("wid-"):
                out.append(fid + " [widget]: id 는 wid- 로 시작한다(삽화 id 와 안 겹치게)")
            if fid in seen:
                out.append(fid + " [widget]: id 가 겹친다")
            seen.add(fid)
            is_v26 = str(ch.get("schemaVersion") or "").strip() == "2.6"
            if not is_v26:
                if not it.get("anchorText"):
                    out.append(fid + " [widget]: anchorText 가 없다 — 본문 어느 단락 뒤인지 정한다")
                else:
                    _idx, bad = resolve_anchor_text(split_paragraphs(s.get("content") or ""), it["anchorText"])
                    if bad:
                        out.append("%s [widget]: anchorText 를 본문에서 못 찾았다 — %s" % (fid, bad))
            for why in widget_problems(it.get("widget")):
                out.append("%s [widget]: %s" % (fid, why))
    for coll in ("derivation", "practice", "problems"):
        for item in ch.get(coll) or []:
            if isinstance(item, dict) and "widgets" in item:
                out.append("%s/%s [widgets]: 위젯은 지금 이론 절에만 둔다" % (coll, item.get("id")))
    return out


def attach_widgets(ch):
    """lint 를 마친 장의 `widgets[]` 를 그 절 `diagrams[]` 끝에 위젯 삽화로 옮긴 새 장(영상 붙이기와 같은 길).
    lint 앞에 두지 않는 까닭: 삽화 검사(check_svg)가 svg 없는 항목을 «viewBox 없음» 으로 신고한다."""
    from .checks_content import resolve_anchor_text, split_paragraphs
    is_v26 = str(ch.get("schemaVersion") or "").strip() == "2.6"
    sections, moved = [], False
    for s in ch["theory"]["sections"]:
        items = s.get("widgets") or []
        if not items:
            sections.append(s)
            continue
        add = []
        for it in items:
            if is_v26:
                idx = 1
            else:
                idx, _bad = resolve_anchor_text(split_paragraphs(s["content"]), it["anchorText"])
            diagram = {"id": it["id"], "afterParagraph": idx, "title": it.get("title") or "", "widget": it["widget"]}
            label = it.get("tabLabel")
            if is_v26 and isinstance(label, str) and label.strip():
                diagram["tabLabel"] = label
            add.append(diagram)
        rest = {k: v for k, v in s.items() if k != "widgets"}
        sections.append(dict(rest, diagrams=list(s.get("diagrams") or []) + add))
        moved = True
    return dict(ch, theory=dict(ch["theory"], sections=sections)) if moved else ch


# ── 파이썬 기준 계산 — 뷰어 JS 와 같은 식(대조용) ─────────────────────────────

def mohr_state(sx, sy, txy, theta_deg):
    """돌린 요소의 σx1 · τx1y1 · σy1 과 주응력 · 면내 최대 전단 · 주응력각 θp1(도, x 면에서 반시계)."""
    t2 = math.radians(2 * theta_deg)
    avg, half = (sx + sy) / 2, (sx - sy) / 2
    s1 = avg + half * math.cos(t2) + txy * math.sin(t2)
    t1 = -half * math.sin(t2) + txy * math.cos(t2)
    r = math.hypot(half, txy)
    tp = (math.degrees(math.atan2(txy, half)) / 2) % 180 if r > 1e-9 else float("nan")
    return {"sx1": s1, "txy1": t1, "sy1": sx + sy - s1, "s1": avg + r, "s2": avg - r, "tmax": r, "thp": tp}


def beam_point_load(L, P, a, EI, x=None):
    """단순보 집중하중: 반력 · 최대 모멘트 · 하중점 처짐 · 최대 처짐과 그 자리(m, kN, kN·m, mm).
    x 를 주면 그 자리 처짐(mm, 아래 양수)도 낸다. 처짐식은 표준 보 처짐 공식 5 경우."""
    b = L - a

    def v(xx):   # 아래 양수, m
        base = P * b * xx * (L * L - b * b - xx * xx) / (6 * L * EI)
        return base + (P * (xx - a) ** 3 / (6 * EI) if xx > a else 0.0)

    lo, hi = (a, b) if a >= b else (b, a)   # hi 는 짧은 쪽 거리
    xm = 0.0 if hi <= 1e-12 else math.sqrt((L * L - hi * hi) / 3)
    dmax = 0.0 if hi <= 1e-12 else P * hi * (L * L - hi * hi) ** 1.5 / (9 * math.sqrt(3) * L * EI)
    out = {"RA": P * b / L, "RB": P * a / L, "Mmax": P * a * b / L,
           "dD": P * a * a * b * b / (3 * L * EI) * 1000, "dmax": dmax * 1000,
           "xmax": 0.0 if hi <= 1e-12 else (xm if a >= b else L - xm)}
    if x is not None:
        out["v"] = v(x) * 1000
    return out


def beam_overhang_numeric(L, c, P, a, EI, n=60000):
    """내민보(핀 0 · 롤러 L · 끝 L+c) 집중하중을 **수치 두 번 적분**으로 푼 판 — 뷰어의 맥컬리 닫힌 꼴과 독립 대조용.
    돌려줌: 반력 · |M| 최대(부호 유지) · 하중점 처짐 · |δ| 최대(아래 양수, mm)와 그 자리."""
    LT = L + c
    RB = P * a / L
    RA = P - RB
    h = LT / n
    xs = [i * h for i in range(n + 1)]
    m = [RA * x - P * max(0.0, x - a) + RB * max(0.0, x - L) for x in xs]
    slope, w = [0.0], [0.0]
    for i in range(1, n + 1):                      # EI·w'' = M, w(0) = w'(0) = 0 (사다리꼴)
        slope.append(slope[-1] + (m[i - 1] + m[i]) / 2 * h)
        w.append(w[-1] + (slope[-2] + slope[-1]) / 2 * h)
    kL = int(round(L / h))
    c1 = -w[kL] / xs[kL]                           # v(L) = 0 이 되게 C₁x 를 더한다
    dmm = [-(w[i] + c1 * xs[i]) / EI * 1000 for i in range(n + 1)]
    iM = max(range(n + 1), key=lambda i: abs(m[i]))
    iD = max(range(n + 1), key=lambda i: abs(dmm[i]))
    ia = int(round(a / h))
    return {"RA": RA, "RB": RB, "Mext": m[iM], "xM": xs[iM], "dD": dmm[ia], "dmax": dmm[iD], "xmax": xs[iD]}


def rlc_freq(R, L_mH, C_uF, r):
    """직렬 RLC 주파수 응답: |H| · ∠H(도) · 봉우리 크기와 그 자리(ζ < 1/√2 일 때)."""
    L, C = L_mH * 1e-3, C_uF * 1e-6
    z = R / 2 * math.sqrt(C / L)
    mag = 1 / math.hypot(1 - r * r, 2 * z * r)
    ph = -math.degrees(math.atan2(2 * z * r, 1 - r * r))
    pk, rpk = (1 / (2 * z * math.sqrt(1 - z * z)), math.sqrt(1 - 2 * z * z)) if z < 1 / math.sqrt(2) else (1.0, 0.0)
    return {"zeta": z, "mag": mag, "phase": ph, "peak": pk, "rpeak": rpk}


def rlc_step(R, L_mH, C_uF, t=None):
    """직렬 RLC: ωn · ζ · 감쇠 갈래 · 초과(%) · 첫 봉우리 시각(ms). t(ms)를 주면 vC/V 도 낸다."""
    L, C = L_mH * 1e-3, C_uF * 1e-6
    wn = 1 / math.sqrt(L * C)
    z = R / 2 * math.sqrt(C / L)
    crit = abs(z - 1) < 1e-9
    undamped = z < 1e-9
    out = {"wn": wn, "zeta": z, "Rc": 2 * math.sqrt(L / C)}
    if crit:
        out.update(kind="임계감쇠", overshoot=0.0, tpeak=None)
    elif z < 1:
        wd = wn * math.sqrt(1 - z * z)
        out.update(kind="무감쇠" if undamped else "부족감쇠",
                   overshoot=100.0 if undamped else 100 * math.exp(-math.pi * z / math.sqrt(1 - z * z)),
                   tpeak=math.pi / wd * 1000)
    else:
        out.update(kind="과감쇠", overshoot=0.0, tpeak=None)
    if t is not None:
        s = t * 1e-3
        if crit:
            y = 1 - math.exp(-wn * s) * (1 + wn * s)
        elif z < 1:
            wd = wn * math.sqrt(1 - z * z)
            y = 1 - math.exp(-z * wn * s) * (math.cos(wd * s) + z / math.sqrt(1 - z * z) * math.sin(wd * s))
        else:
            q = math.sqrt(z * z - 1)
            p1, p2 = -wn * (z - q), -wn * (z + q)
            y = 1 + (p2 * math.exp(p1 * s) - p1 * math.exp(p2 * s)) / (p1 - p2)
        out["y"] = y
    return out


def thermal_bar(alpha_u, L_mm, E_GPa, dT):
    """정정 봉 늘음 δ(mm) = αΔT·L 과 양 끝 고정 봉 응력 σ(MPa, 압축 음수) = −EαΔT."""
    a = alpha_u * 1e-6
    return {"delta": a * dT * L_mm, "sigma": -E_GPa * 1e3 * a * dT}


def brayton_state(k, T1, T3, r):
    """냉공기표준 브레이턴: 열효율 · T2 · T4 · 정미 일 ÷ c_p(K) · 역일비(= T2/T3) · 최대 일 압력비 (T3/T1)^(k/(2(k−1)))."""
    e = (k - 1) / k
    t2, t4 = T1 * r ** e, T3 / r ** e
    return {"eta": 1 - r ** -e, "T2": t2, "T4": t4, "wnet": (T3 - t4) - (t2 - T1),
            "bwr": t2 / T3, "ropt": (T3 / T1) ** (k / (2 * (k - 1)))}


def otto_state(k, T1, r):
    """냉공기표준 오토: 열효율 1 − r^(1−k) 와 압축 끝 온도 T2 = T1·r^(k−1)."""
    return {"eta": 1 - r ** (1 - k), "T2": T1 * r ** (k - 1)}


def fourier_partial(N, x):
    """f(x) = 1 + x 의 푸리에 부분합 S_N(x) = 1 + Σ 2(−1)^(n+1)/(nπ) sin(nπx)."""
    return 1 + sum(2 * (-1) ** (n + 1) / (n * math.pi) * math.sin(n * math.pi * x) for n in range(1, int(N) + 1))


def fourier_peak(N):
    """0 < x < 1 에서 f(x)=1+x 부분합의 첫 깁스 봉우리 — 닫힌 극값 x_peak = N/(N+1)."""
    n = max(1, int(N))
    xp = n / (n + 1)
    return (fourier_partial(n, xp), xp)


def existence_alpha(a, b, K):
    """해가 보장되는 구간 α = min(a, b/K)."""
    return min(a, b / K)


def quad_axes(a11, a12, a22, phi_deg):
    """새 축 y1 을 φ 만큼 돌린 이차형식 계수 c11, 2·c12, c22 와 고유값 · 주축각(도, 큰 고유값 쪽)."""
    p = math.radians(phi_deg)
    c, s = math.cos(p), math.sin(p)
    avg, rr = (a11 + a22) / 2, math.hypot((a11 - a22) / 2, a12)
    return {"c11": a11 * c * c + 2 * a12 * s * c + a22 * s * s, "c12x2": 2 * ((a22 - a11) * s * c + a12 * (c * c - s * s)),
            "c22": a11 * s * s - 2 * a12 * s * c + a22 * c * c, "l1": avg + rr, "l2": avg - rr,
            "thp": (0.5 * math.degrees(math.atan2(2 * a12, a11 - a22)) + 180) % 180}


def complex_map(f, x, y):
    """복소 사상 w = f(z) 의 (u, v). f: 0 = z²(u = x² − y², v = 2xy), 1 = z 의 켤레, 2 = e^z. 뷰어 wgCmap 과 같은 식."""
    if f == 1:
        return (x, -y)
    if f == 2:
        return (math.exp(x) * math.cos(y), math.exp(x) * math.sin(y))
    return (x * x - y * y, 2 * x * y)


def exergy_heat(Ts, Tu, eta, T0):
    """열 공급의 엑서지 효율 ε = η·a_u/a_s (a = 1 − T₀/T) 와 두 몫 (ε, a_s, a_u). 뷰어 wgExHeatEps 와 같은 식(교재 ε 식 그대로)."""
    a_s, a_u = 1 - T0 / Ts, 1 - T0 / Tu
    return (eta * a_u / a_s, a_s, a_u)


def vdw_reduced_p(Tr, vr):
    """반데르발스 식의 환산 꼴 p_R = 8T_R/(3v_R−1) − 3/v_R² (임계 비체적 v_c=3b, p_c=a/27b², RT_c=8a/27b 로 무차원화). 뷰어 wgVdwP 와 같은 식."""
    return 8 * Tr / (3 * vr - 1) - 3 / (vr * vr)


def vdw_extrema(Tr):
    """(∂p/∂v)_T = 0 ⇔ 4T_R v_R³ = (3v_R−1)² 의 근(v_R > 1/3) — 작은 쪽이 극소, 큰 쪽이 극대. T_R ≥ 1 이면 없다. 뷰어 wgVdwExtrema 와 같은 훑기 + 이분법."""
    def f(v):
        return 4 * Tr * v ** 3 - (3 * v - 1) ** 2
    roots, n = [], 4000
    for i in range(n):
        lo, hi = 0.34 + 5.66 * i / n, 0.34 + 5.66 * (i + 1) / n
        if f(lo) * f(hi) < 0:
            for _ in range(50):
                mid = (lo + hi) / 2
                if f(lo) * f(mid) <= 0:
                    hi = mid
                else:
                    lo = mid
            roots.append((lo + hi) / 2)
    return roots


def rc_response(R_k, C_u, V0, Vinf, t):
    """RC 완전응답: τ = R·C(R kΩ · C µF → s) 와 v(t) = V∞ + (V0 − V∞)e^(−t/τ). 뷰어 wgRcTau · wgRcAt 와 같은 식."""
    tau = R_k * C_u * 1e-3
    return tau, Vinf + (V0 - Vinf) * math.exp(-t / tau)


def bjt_switch(Vcc, Rc_k, Rb_k, beta, Vg, Vsat, vin):
    """BJT 스위치 이상화 모델(전류 mA): i_B, i_C, v_CE, 모드, 포화 최소 i_B. 뷰어 wgBjtState 와 같은 식."""
    ib = max(0.0, (vin - Vg) / Rb_k)
    icsat = (Vcc - Vsat) / Rc_k
    if ib <= 0:
        ic, vce, mode = 0.0, Vcc, "차단"
    elif beta * ib < icsat:
        ic = beta * ib
        vce, mode = Vcc - ic * Rc_k, "활성"
    else:
        ic, vce, mode = icsat, Vsat, "포화"
    return {"ib": ib, "ic": ic, "vce": vce, "mode": mode, "icsat": icsat, "ibmin": icsat / beta}


def pwm_rc_steady(D, ratio):
    """PWM → RC 정상 상태 봉우리와 골(V_OH 의 비율). a = e^(−D/ratio), b = e^(−(1−D)/ratio), v_max = (1−a)/(1−ab), v_min = b·v_max. 주기 T = 1."""
    a, b = math.exp(-D / ratio), math.exp(-(1 - D) / ratio)
    hi = (1 - a) / (1 - a * b)
    return hi, hi * b


def pwm_rc_simulate(D, ratio, n):
    """0 V 에서 출발한 n 주기를 한 주기씩 닫힌 식으로 이어 가 마지막 주기 끝 전압(V_OH 의 비율)을 낸다 — 정상 상태 값과 대조하는 독립 경로."""
    v = 0.0
    for _ in range(n):
        vh = 1 + (v - 1) * math.exp(-D / ratio)
        v = vh * math.exp(-(1 - D) / ratio)
    return v


def lpf_response(r):
    """1차 저역통과 G = 1/(1 + jr): (|G|, ∠G 도). r = ω/ω0."""
    return 1 / math.sqrt(1 + r * r), -math.degrees(math.atan(r))


def msd_freq(M, c, k, r):
    """질량 · 스프링 · 댐퍼 주파수 응답: ω_n · ζ · |G| · ∠G(도). rlc_freq 와 같은 ζ 꼴 식을 M · c · k 로."""
    wn, z = math.sqrt(k / M), c / (2 * math.sqrt(M * k))
    return {"wn": wn, "zeta": z, "mag": 1 / math.hypot(1 - r * r, 2 * z * r), "phase": -math.degrees(math.atan2(2 * z * r, 1 - r * r))}


def rotating_tank(R, h0, H, w):
    """회전 원통 수면 z_s(r) = h_c + ω²r²/(2g)의 국면과 h_c · 가장자리 높이 · r0 · 바닥 압력차 dp(물 ρ=1000).
    국면 0 = 부피 보존, 1 = 넘침, 2 = 넘치고 바닥 드러남, 3 = 넘치지 않고 바닥 드러남."""
    g = G_STD
    k = w * w / (2 * g)
    hv = h0 - k * R * R / 2
    if hv >= 0:
        edge = hv + k * R * R
        if edge <= H:
            return {"phase": 0, "hc": hv, "edge": edge, "r0": 0.0, "dp": 0.5 * 1000 * w * w * R * R}
        hc = H - k * R * R
        if hc >= 0:
            return {"phase": 1, "hc": hc, "edge": H, "r0": 0.0, "dp": 0.5 * 1000 * w * w * R * R}
        r0 = math.sqrt(-hc / k)
        return {"phase": 2, "hc": hc, "edge": H, "r0": r0, "dp": 1000 * g * H}
    d = 2 * R * math.sqrt(g * h0) / w
    edge = k * d
    if edge <= H:
        r0 = math.sqrt(R * R - d)
        return {"phase": 3, "hc": -k * (R * R - d), "edge": edge, "r0": r0, "dp": 1000 * g * edge}
    hc = H - k * R * R
    r0 = math.sqrt(-hc / k)
    return {"phase": 2, "hc": hc, "edge": H, "r0": r0, "dp": 1000 * g * H}


def accel_tank(b, h, H, ax, az):
    """가속 탱크 수면: tanθ = |a_x|/(g + a_z), 높은 쪽 수면 높이 · 앞쪽 바닥이 드러나는가 · 넘치는가. 뷰어 wgAccelState 와 같은 식."""
    t = abs(ax) / (G_STD + az)
    if t * b / 2 <= h:
        hi, wet = h + t * b / 2, b
    else:
        hi = math.sqrt(2 * b * h * t)
        wet = hi / t
    spill = False
    if hi > H:
        spill = True
        hi = H
        wet = min(b, H / t)
    dry = wet < b - 1e-9
    return {"t": t, "theta": math.degrees(math.atan(t)), "hi": hi, "wet": wet, "dry": dry, "spill": spill, "low": 0.0 if dry else hi - t * b}


def column_modes(EI, L, p):
    """핀지지 이상 기둥: P_cr = π²EI/L², p = P ÷ P_cr 일 때 kL = π√p, 시험 곡선 v = sin kx 가 위쪽 핀에 닿는가(|sin kL| < 0.02, 뷰어 wgColState 와 같은 문턱)와 모드 n."""
    kL = math.pi * math.sqrt(p)
    s = math.sin(kL)
    n = int(math.floor(math.sqrt(p) + 0.5))
    return {"Pcr": math.pi ** 2 * EI / L ** 2, "kL": kL, "s": s, "n": n, "ok": n >= 1 and abs(s) < 0.02}


def dot_angle(x, y, bx, by):
    """a = 〈x, y〉 · b = 〈bx, by〉: 내적, 사이각(도), b 위 성분 a·b/‖b‖, 사영 벡터. 직각 문턱 |θ − 90°| < 0.5° (뷰어 wgDotState)."""
    d = x * bx + y * by
    na, nb = math.hypot(x, y), math.hypot(bx, by)
    th = math.degrees(math.acos(max(-1.0, min(1.0, d / (na * nb))))) if na > 1e-9 else float("nan")
    comp = d / nb
    return {"dot": d, "th": th, "comp": comp, "proj": (comp * bx / nb, comp * by / nb), "right": th == th and abs(th - 90) < 0.5}


def det_area(a, b, c, d):
    """det = ad − bc = 열벡터 〈a, c〉 · 〈b, d〉 평행사변형의 부호 있는 넓이. 납작함 문턱 |det| < 1e-6 (뷰어 wgDetState)."""
    det = a * d - b * c
    return {"det": det, "area": abs(det), "flat": abs(det) < 1e-6}


def eig_dir(a, b, c, d, phi_deg):
    """x = 〈cos φ, sin φ〉 와 Ax 가 한 직선인가(|sin 사잇각| < 0.02, 뷰어 wgEigState) · 고유값 · 고유벡터 방향(0 ~ 180°)."""
    t = math.radians(phi_deg)
    ux, uy = math.cos(t), math.sin(t)
    ax, ay = a * ux + b * uy, c * ux + d * uy
    n = math.hypot(ax, ay)
    sn = (ux * ay - uy * ax) / n if n > 1e-9 else 0.0
    par = n < 1e-9 or abs(sn) < 0.02
    tr, det = a + d, a * d - b * c
    disc = tr * tr / 4 - det
    real = disc >= -1e-12
    sq = math.sqrt(max(disc, 0.0)) if real else 0.0
    l1, l2 = tr / 2 + sq, tr / 2 - sq

    iso = abs(b) <= 1e-9 and abs(c) <= 1e-9 and abs(a - d) <= 1e-9

    def direction(lam):
        if iso:
            return float("nan")
        if abs(b) > 1e-9:
            v = (b, lam - a)
        elif abs(c) > 1e-9:
            v = (lam - d, c)
        else:
            v = (1, 0) if abs(lam - a) < abs(lam - d) else (0, 1)
        return math.degrees(math.atan2(v[1], v[0])) % 180

    return {"par": par, "lam": (0.0 if n < 1e-9 else ux * ax + uy * ay) if par else float("nan"), "real": real, "iso": iso,
            "l1": l1, "l2": l2, "d1": direction(l1) if real else float("nan"), "d2": direction(l2) if real else float("nan")}


LSQ_POINTS = ((0, 1), (1, 2), (2, 2), (3, 4))


def lsq_line(a, b):
    """네 점 LSQ_POINTS 에 y = ax + b 의 제곱합 E 와 최소제곱 직선 (a*, b*) · E_min(뷰어 wgLsqState)."""
    n = len(LSQ_POINTS)
    sx = sum(q[0] for q in LSQ_POINTS)
    sy = sum(q[1] for q in LSQ_POINTS)
    sxx = sum(q[0] ** 2 for q in LSQ_POINTS)
    sxy = sum(q[0] * q[1] for q in LSQ_POINTS)
    as_ = (n * sxy - sx * sy) / (n * sxx - sx * sx)
    bs = (sy - as_ * sx) / n
    return {"E": sum((q[1] - a * q[0] - b) ** 2 for q in LSQ_POINTS), "as": as_, "bs": bs,
            "Emin": sum((q[1] - as_ * q[0] - bs) ** 2 for q in LSQ_POINTS)}


def dir_deriv(x0, y0, th_deg):
    """f = x²y + y 의 방향도함수 D_u f = f_x cos θ + f_y sin θ, G = 〈2xy, x² + 1〉, 최댓값 방향 θ_G(도, 0 ~ 360)."""
    fx, fy = 2 * x0 * y0, x0 * x0 + 1
    t = math.radians(th_deg)
    return {"fx": fx, "fy": fy, "gn": math.hypot(fx, fy), "thg": math.degrees(math.atan2(fy, fx)) % 360, "D": fx * math.cos(t) + fy * math.sin(t)}


def field_state(f, x, y):
    """2차원 장 f=0 〈x,y〉 · 1 〈−y,x〉 · 2 〈y,0〉 · 3 〈x²,xy〉 의 야코비 J = [F1x, F1y, F2x, F2y], div = F1x + F2y, curl_z = F2x − F1y."""
    J = {0: (1, 0, 0, 1), 1: (0, -1, 1, 0), 2: (0, 1, 0, 0)}.get(f, (2 * x, 0, y, x))
    return {"J": J, "div": J[0] + J[3], "curl": J[2] - J[1]}


def forced_resonance(r):
    """사각파(주기 2, 진폭 1) 푸리에 b_n = 4/(nπ)(n 홀수) 의 항 응답 B_n = b_n/(ω² − n²π²), ω = rπ. r 이 홀수 정수면 공진(∞ + 영년항)."""
    w = math.pi * r
    B = []
    res_n = 0
    for n in range(1, 10):
        bn = 4 / (n * math.pi) if n % 2 else 0.0
        if bn == 0:
            B.append(0.0)
        elif abs(r - n) < 1e-6:
            B.append(math.inf)
            res_n = n
        else:
            den = (r - n) * (r + n) * math.pi * math.pi
            B.append(bn / den)
    near = max(1, min(9, int(math.floor(r + 0.5))))
    return {"w": w, "B": B, "near": near, "gap": abs(r - near), "resN": res_n}


def geom_partial(x, y, N):
    """z = x + iy 의 부분합 S_N = Σ_{k<N} z^k 와 |z| < 1 일 때 극한 1/(1 − z), 남은 거리(뷰어 wgGeomState)."""
    z = complex(x, y)
    S = sum(z ** k for k in range(int(N)))
    conv = abs(z) < 1
    L = 1 / (1 - z) if conv else None
    return {"S": S, "conv": conv, "L": L, "err": abs(S - L) if conv else float("nan")}


def taylor_radius(z0, N):
    """1/(1 + x²) 의 x = z0 중심 테일러 계수 a_k = Im((−1)^k w^{k+1}), w = 1/(z0 − i), 수렴 반지름 √(1 + z0²), 구간 밖 점 xo = z0 + 1.2R 의 참값 · N 차 값."""
    w = 1 / complex(z0, -1)
    a = [((-1) ** k * w ** (k + 1)).imag for k in range(int(N) + 1)]
    R = math.sqrt(1 + z0 * z0)
    xo = z0 + 1.2 * R
    return {"a": a, "R": R, "xo": xo, "fo": 1 / (1 + xo * xo), "to": sum(ak * (xo - z0) ** k for k, ak in enumerate(a))}


def friction_hill(r0, h0, h, mu, sf):
    """업세팅 한 순간의 마찰언덕(뷰어 wgFhState). 부피 일정 r_o = r0√(h0/h), x = 2μr_o/h, 중심 압력 σ_f e^x,
    적분 정확값 F = σ_f·πr_o²·2(e^x − 1 − x)/x²(x → 0 이면 1), 교재 근사 F = σ_f·πr_o²(1 + x/3). 힘은 kN(mm · MPa → N ÷ 1000)."""
    ro = r0 * math.sqrt(h0 / h)
    x = 2 * mu * ro / h
    f0 = sf * math.pi * ro * ro / 1e3
    k = 1.0 if x < 1e-6 else 2 * (math.exp(x) - 1 - x) / (x * x)
    return {"ro": ro, "x": x, "p0": sf * math.exp(x), "pavg": sf * k, "F0": f0, "Fa": f0 * (1 + x / 3), "Fe": f0 * k, "s": h0 - h}


def vec_sum(F1, F2, theta_deg):
    """두 힘의 합력 — 코사인 법칙 R, F1 과의 사이각 α(atan2 꼴, 사인 법칙과 같다). 뷰어 wgVecState 의 파이썬 판."""
    t = math.radians(theta_deg)
    rx, ry = F1 + F2 * math.cos(t), F2 * math.sin(t)
    R = math.sqrt(F1 * F1 + F2 * F2 + 2 * F1 * F2 * math.cos(t))
    return {"R": R, "alpha": math.degrees(math.atan2(ry, rx)) if R > 1e-9 else float("nan"), "rx": rx, "ry": ry,
            "lo": abs(F1 - F2), "hi": F1 + F2}


def inertia_rotate(Ix, Iy, Ixy, theta_deg):
    """축을 돌린 단면 2차 모멘트 — 회전 변환식 · 주축각 tan2θp = −2Ixy/(Ix − Iy). 뷰어 wgInertState 의 파이썬 판."""
    t2 = math.radians(2 * theta_deg)
    avg, half = (Ix + Iy) / 2, (Ix - Iy) / 2
    R = math.hypot(half, Ixy)
    ix1 = avg + half * math.cos(t2) - Ixy * math.sin(t2)
    return {"ix1": ix1, "iy1": Ix + Iy - ix1, "ixy1": half * math.sin(t2) + Ixy * math.cos(t2), "avg": avg, "R": R,
            "imax": avg + R, "imin": avg - R, "thp": (math.degrees(math.atan2(-Ixy, half)) / 2) % 180}


def beam_load_types(L, P, w, M0, typ, a):
    """단순지지보 세 하중의 반력 · 도약 · |M| 최대. 극값은 매듭과 V = 0 인 자리에서만 잰다. 뷰어 wgBltState 의 파이썬 판."""
    if typ == 0:
        rb = P * a / L
        ra = P - rb
    elif typ == 1:
        W = w * (L - a)
        rb = W * (a + L) / 2 / L
        ra = W - rb
    else:
        ra, rb = -M0 / L, M0 / L

    def vm(x, right):
        past = x > a or (x == a and right)
        V, M = ra, ra * x
        if past:
            if typ == 0:
                V -= P
                M -= P * (x - a)
            elif typ == 1:
                V -= w * (x - a)
                M -= w * (x - a) ** 2 / 2
            else:
                M += M0
        return V, M

    vl, vr = vm(a, False), vm(a, True)
    cand = [(0, True), (a, False), (a, True), (L, False)]
    if typ == 1:
        cand.append((a + ra / w, True))
    mx, xm = 0.0, 0.0
    for x, right in cand:
        M = vm(x, right)[1]
        if abs(M) > mx + 1e-12:
            mx, xm = abs(M), x
    return {"RA": ra, "RB": rb, "dV": vr[0] - vl[0], "dM": vr[1] - vl[1], "Mmax": mx, "xM": xm, "M_end": vm(L, False)[1]}


def at_bars(a1, a2, a3, a4, T, v0):
    """구간마다 일정한 가속도 넷의 v · s · 이동거리. 뷰어 wgAtState 의 파이썬 판. 이동거리는 v 가 0 을 가로지르는 구간을 둘로 쪼개 절댓값 면적을 더한다."""
    dt = T / 4.0
    v, s, path = [v0], [0.0], 0.0
    for a in (a1, a2, a3, a4):
        va = v[-1]
        vb = va + a * dt
        s.append(s[-1] + va * dt + a * dt * dt / 2)
        v.append(vb)
        if va * vb >= 0:
            path += abs(va + vb) / 2 * dt
        else:
            t0 = dt * abs(va) / (abs(va) + abs(vb))
            path += (abs(va) * t0 + abs(vb) * (dt - t0)) / 2
    vmax = max(v)
    return {"v": v, "s": s, "vend": v[-1], "send": s[-1], "path": path, "vmax": vmax, "tvmax": dt * v.index(vmax), "vmin": min(v)}


def nt_accel(v, at, rho):
    """접선 · 법선 가속도 — a_n = v²/ρ, 크기, t 축과의 각(도, a=0이면 미정 nan). 뷰어 wgNtState 의 파이썬 판."""
    an = v * v / rho
    a = math.hypot(at, an)
    return {"an": an, "at": at, "a": a, "beta": math.degrees(math.atan2(an, at)) if a > 1e-9 else float("nan")}


def polar_terms(r, rd, rdd, wd, wdd):
    """극좌표 가속도 항 — a_r = r̈ − rθ̇², a_θ = rθ̈ + 2ṙθ̇. 뷰어 wgPolarState 의 파이썬 판."""
    t = {"ar1": rdd, "ar2": -r * wd * wd, "at1": r * wdd, "at2": 2 * rd * wd}
    t["ar"] = t["ar1"] + t["ar2"]
    t["at"] = t["at1"] + t["at2"]
    t["vr"] = rd
    t["vt"] = r * wd
    return t


def brake_cart(m, dA, dB, h, a):
    """급제동 대차의 바퀴 반력 — ΣFy · ΣM_G = 0. 뷰어 wgBrakeState 의 파이썬 판. NA < 0 이면 뒷바퀴가 떠 값이 무효다."""
    g = 9.81
    L = dA + dB
    NB = m * (g * dA + a * h) / L
    NA = m * (g * dB - a * h) / L
    return {"NA": NA, "NB": NB, "F": m * a, "atip": g * dB / h, "W": m * g, "lift": NA < 0}


def euler_steps(h, xend):
    """y' = x + y, y(0) = 1 의 오일러 꺾은선. 뷰어 wgEulerState 의 파이썬 판 — 마지막 걸음은 xend 를 넘지 않게 남은 길이만큼."""
    pts = [(0.0, 1.0)]
    x, y = 0.0, 1.0
    n = int(math.floor(xend / h + 1e-9))
    for _ in range(n):
        y += h * (x + y)
        x += h
        pts.append((x, y))
    rest = xend - n * h
    if rest > 1e-9:
        y += rest * (x + y)
        x = xend
        pts.append((x, y))
    exact = 2 * math.exp(xend) - xend - 1
    return {"pts": pts, "n": len(pts) - 1, "yN": y, "exact": exact, "err": exact - y, "ratio": (exact - y) / h}


def const_roots(a, b):
    """y'' + a y' + b y = 0, y(0) = 1, y'(0) = 0 의 케이스(0 서로 다른 실근 · 1 중근 · 2 복소근)와 근. 뷰어 wgConstState 의 파이썬 판."""
    d = a * a - 4 * b
    cs = 1 if abs(d) < 1e-9 else (0 if d > 0 else 2)
    r = {"disc": d, "cs": cs}
    if cs == 0:
        s = math.sqrt(d)
        r["l1"], r["l2"] = (-a + s) / 2, (-a - s) / 2
        r["c1"], r["c2"] = -r["l2"] / (r["l1"] - r["l2"]), r["l1"] / (r["l1"] - r["l2"])
    elif cs == 1:
        r["l1"] = r["l2"] = -a / 2
        r["c1"], r["c2"] = 1.0, -r["l1"]
    else:
        r["re"], r["w"] = -a / 2, math.sqrt(b - a * a / 4)
        r["B"] = (a / 2) / r["w"]
        r["amp"] = math.hypot(1, r["B"])
    return r


def const_roots_y(a, b, x):
    """const_roots 의 해 y(x)."""
    r = const_roots(a, b)
    if r["cs"] == 0:
        return r["c1"] * math.exp(r["l1"] * x) + r["c2"] * math.exp(r["l2"] * x)
    if r["cs"] == 1:
        return (r["c1"] + r["c2"] * x) * math.exp(r["l1"] * x)
    return math.exp(r["re"] * x) * (math.cos(r["w"] * x) + r["B"] * math.sin(r["w"] * x))


def pq_plane(p, q):
    """눕힌 계 A = [[0, 1], [−q, p]] 의 임계점 유형 t(0 안장 · 1 q = 0 · 2 중심 · 3 나선 · 4 마디), 안정성 stab(−1 표 밖 · 0 불안정 · 1 안정 · 2 안정하고 끌어당김). 뷰어 wgPqState 의 파이썬 판."""
    def z(v):
        return abs(v) < 1e-9
    d = p * p - 4 * q
    deg = False
    if z(q):
        t = 1
    elif q < 0:
        t = 0
    elif z(p):
        t = 2
    elif d < -1e-9:
        t = 3
    else:
        t = 4
        deg = z(d)
    if z(q):
        stab = -1
    elif p > 1e-9 or q < 0:
        stab = 0
    else:
        stab = 2 if p < -1e-9 else 1
    real = d >= -1e-9
    sq = math.sqrt(max(d, 0)) if real else 0.0
    return {"disc": d, "t": t, "deg": deg, "stab": stab, "real": real, "l1": p / 2 + sq / 2, "l2": p / 2 - sq / 2, "re": p / 2, "im": 0.0 if real else math.sqrt(-d) / 2}


def conv_slide(pair, t):
    """합성곱 짝 셋의 닫힌 식과 심프슨(400 구간) 수치 적분. 뷰어 wgConvState 의 파이썬 판."""
    def f(s):
        return math.sin(s) if pair == 0 else (1.0 if pair == 1 else math.exp(-s))
    if pair == 0:
        val = (math.sin(t) - t * math.cos(t)) / 2
    elif pair == 1:
        val = 1 - math.cos(t)
    else:
        val = (math.sin(t) - math.cos(t) + math.exp(-t)) / 2
    num = 0.0
    if t > 0:
        n = 400
        h = t / n
        for i in range(n + 1):
            num += (1 if i in (0, n) else (4 if i % 2 else 2)) * f(i * h) * math.sin(t - i * h)
        num *= h / 3
    return {"val": val, "num": num, "neg": val < -1e-9}


def colebrook(eD, Re):
    """Colebrook 1/√f = −2 log(ε/3.7D + 2.51/(Re√f)) 를 고정점 반복으로 푼 f."""
    x = 1 / math.sqrt(0.02)
    for _ in range(200):
        x = -2 * math.log10(eD / 3.7 + 2.51 * x / Re)
    return 1 / (x * x)


def haaland(eD, Re):
    """Haaland 1/√f = −1.8 log[(ε/3.7D)^1.11 + 6.9/Re] 의 f."""
    x = -1.8 * math.log10((eD / 3.7) ** 1.11 + 6.9 / Re)
    return 1 / (x * x)


# ── 2026-11-23 2배치 위젯 11종의 파이썬 판. 뷰어 *State 함수와 같은 식 · 같은 상수(회귀가 node 로 돌린 뷰어 값과 대조).
#   못 보는 것: 그림 배치(브라우저 판정) · 증기표 마디 사이는 뷰어와 같은 직선 보간이라 표 원본과의 차이는 마디 간격이 정한다.
def interp(xs, ys, x):
    """마디 직선 보간(xs 는 증가) — 끝 밖은 끝값. 뷰어 wgInterp."""
    n = len(xs)
    if x <= xs[0]:
        return ys[0]
    if x >= xs[n - 1]:
        return ys[n - 1]
    for i in range(1, n):
        if x <= xs[i]:
            return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1])
    return ys[n - 1]


def pchip(xs, ys):
    """단조 3차 에르미트(Fritsch–Carlson). 뷰어 wgPchip · data/기계재료/ch10-visual-audit-figures.py 의 pchip 과 같다."""
    n = len(xs)
    h = [xs[i + 1] - xs[i] for i in range(n - 1)]
    d = [(ys[i + 1] - ys[i]) / h[i] for i in range(n - 1)]
    m = [0.0] * n
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, n - 1):
        if d[i - 1] * d[i] <= 0:
            m[i] = 0.0
        else:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])

    def f(x):
        if x <= xs[0]:
            return ys[0]
        if x >= xs[-1]:
            return ys[-1]
        k = max(j for j in range(n - 1) if xs[j] <= x)
        t = (x - xs[k]) / h[k]
        return ((2 * t ** 3 - 3 * t ** 2 + 1) * ys[k] + (t ** 3 - 2 * t ** 2 + t) * h[k] * m[k]
                + (-2 * t ** 3 + 3 * t ** 2) * ys[k + 1] + (t ** 3 - t ** 2) * h[k] * m[k + 1])
    return f


def bisect_solve(f, lo, hi, target):
    """f 가 [lo, hi] 에서 단조일 때 f(x) = target(이분법 80 번, 끝점 일치 즉시 반환). 뷰어 wgSolve."""
    flo = f(lo) - target
    if abs(flo) <= 1e-12:
        return lo
    fhi = f(hi) - target
    if abs(fhi) <= 1e-12:
        return hi
    for _ in range(80):
        mid = (lo + hi) / 2
        fm = f(mid) - target
        if (fm < 0) == (flo < 0):
            lo, flo = mid, fm
        else:
            hi = mid
    return (lo + hi) / 2


def _sat(P):
    S = STEAM["sat"]
    i = S["P"].index(P)
    return {"P": P, "T": S["T"][i], "vf": S["vf"][i], "vg": S["vg"][i], "hf": S["hf"][i], "hg": S["hg"][i], "sf": S["sf"][i], "sg": S["sg"][i]}


def _sh(P, c):   # c: 0 T · 1 v · 2 h · 3 s
    return [r[c] for r in STEAM["sh"][str(int(P))]]


PH_P = [10, 50, 100, 200, 500, 1000, 2000, 5000, 10000]
PH_H0, PH_V0, PH_EPS = 83.915, 0.001002, 0.5
PH_NAMES = ["압축액", "포화액", "포화 혼합물", "포화증기", "과열증기"]


def phase_state(ip, q):
    """20 °C 포화액(h0)에서 q 만큼 정압 가열한 상태. 뷰어 wgPhaseState."""
    S = STEAM["sat"]
    P = PH_P[int(round(ip))]
    s = _sat(P)
    h = PH_H0 + q
    r = {"P": P, "h": h, "hf": s["hf"], "hg": s["hg"], "Ts": s["T"], "qf": s["hf"] - PH_H0, "qg": s["hg"] - PH_H0, "x": math.nan}
    e = PH_EPS
    if h < s["hf"] - e:
        r["reg"] = 0
        r["T"] = interp([PH_H0] + S["hf"], [20] + S["T"], h)
        r["v"] = PH_V0 + (s["vf"] - PH_V0) * (r["T"] - 20) / (s["T"] - 20)
    elif h <= s["hf"] + e:
        r.update(reg=1, T=s["T"], v=s["vf"], x=0)
    elif h < s["hg"] - e:
        r["reg"] = 2
        r["x"] = (h - s["hf"]) / (s["hg"] - s["hf"])
        r["T"] = s["T"]
        r["v"] = s["vf"] + r["x"] * (s["vg"] - s["vf"])
    elif h <= s["hg"] + e:
        r.update(reg=3, T=s["T"], v=s["vg"], x=1)
    else:
        r["reg"] = 4
        r["T"] = interp(_sh(P, 2), _sh(P, 0), h)
        r["v"] = interp(_sh(P, 2), _sh(P, 1), h)
    r["name"] = PH_NAMES[r["reg"]]
    return r


RK_PB = [1000, 2000, 4000, 6000, 8000, 10000]
RK_PC = [10, 50, 100, 200]
RK_XMIN = 0.90  # 터빈 출구 건도 경고선 — 교재 랭킨 절이 침식 방지로 드는 「약 90 % 이상」 관행값(위젯은 이보다 낮으면 경고만 띄운다)


def rankine_state(ib, ic, T1):
    """이상 랭킨 사이클(터빈 입구 1 → 등엔트로피 2 → 포화액 3 → 펌프 4). 뷰어 wgRankState."""
    b, c = _sat(RK_PB[int(round(ib))]), _sat(RK_PC[int(round(ic))])
    T1 = max(T1, b["T"])
    if T1 <= b["T"]:
        h1, s1 = b["hg"], b["sg"]
    else:
        h1 = interp(_sh(b["P"], 0), _sh(b["P"], 2), T1)
        s1 = interp(_sh(b["P"], 0), _sh(b["P"], 3), T1)
    x2 = math.nan
    if s1 <= c["sg"]:
        x2 = (s1 - c["sf"]) / (c["sg"] - c["sf"])
        h2 = c["hf"] + x2 * (c["hg"] - c["hf"])
        T2 = c["T"]
    else:
        T2 = interp(_sh(c["P"], 3), _sh(c["P"], 0), s1)
        h2 = interp(_sh(c["P"], 3), _sh(c["P"], 2), s1)
    h4 = c["hf"] + c["vf"] * (b["P"] - c["P"])
    r = {"Pb": b["P"], "Pc": c["P"], "Tsb": b["T"], "Tsc": c["T"], "T1": T1, "h1": h1, "s1": s1, "h2": h2, "x2": x2, "T2": T2, "h3": c["hf"], "s3": c["sf"], "h4": h4}
    r["wt"] = h1 - h2
    r["wp"] = h4 - c["hf"]
    r["qin"] = h1 - h4
    r["wnet"] = r["wt"] - r["wp"]
    r["eta"] = r["wnet"] / r["qin"]
    r["bwr"] = r["wp"] / r["wt"]
    r["Tbar"] = r["qin"] / (s1 - c["sf"])
    r["xok"] = (x2 >= RK_XMIN) if not math.isnan(x2) else True
    return r


PW_V1, PW_P1 = 0.1, 500.0


def poly_work(n, V2):
    """P V^n = 상수 과정의 경계일(kJ). 해석식 · 뷰어 wgPolyWorkState."""
    P2 = PW_P1 * (PW_V1 / V2) ** n
    iso = abs(n - 1) < 1e-6
    wiso = PW_P1 * PW_V1 * math.log(V2 / PW_V1)
    return {"P2": P2, "W": wiso if iso else (P2 * V2 - PW_P1 * PW_V1) / (1 - n), "Wiso": wiso, "P2iso": PW_P1 * PW_V1 / V2}


def poly_work_numeric(n, V2, steps=20000):
    """같은 일을 P dV 의 사다리꼴 적분으로 — 해석식을 독립으로 대조하는 용도."""
    h = (V2 - PW_V1) / steps
    s = 0.0
    for i in range(steps + 1):
        V = PW_V1 + i * h
        s += (0.5 if i in (0, steps) else 1.0) * PW_P1 * (PW_V1 / V) ** n
    return s * h


TS_P1, TS_P2, TS_K, TS_R, TS_T1 = 100.0, 900.0, 1.4, 0.287, 300.0


def two_stage(Px):
    """두 단 압축 총 일(kJ/kg). 뷰어 wgTwoStageState."""
    c = TS_K * TS_R * TS_T1 / (TS_K - 1)
    e = (TS_K - 1) / TS_K
    w1 = c * ((Px / TS_P1) ** e - 1)
    w2 = c * ((TS_P2 / Px) ** e - 1)
    ws = c * ((TS_P2 / TS_P1) ** e - 1)
    Ps = math.sqrt(TS_P1 * TS_P2)
    wo = c * ((Ps / TS_P1) ** e + (TS_P2 / Ps) ** e - 2)
    return {"w1": w1, "w2": w2, "w": w1 + w2, "ws": ws, "Ps": Ps, "wo": wo, "save": 1 - (w1 + w2) / ws, "r1": Px / TS_P1, "r2": TS_P2 / Px}


def miller_plane(h, k, l):
    """단위정육면체 안의 면 hx + ky + lz = m 의 단면. 뷰어 wgMillerState — m 과 단면 넓이 · 꼭짓점 수."""
    h, k, l = int(round(h)), int(round(k)), int(round(l))
    n = math.sqrt(h * h + k * k + l * l)
    if n == 0:
        return {"ok": False}
    C = [((i & 1), (i >> 1) & 1, (i >> 2) & 1) for i in range(8)]
    vals = [h * c[0] + k * c[1] + l * c[2] for c in C]
    mn, mx = min(vals), max(vals)
    # 결정학 정식 원점 이동 O' = ([h<0], [k<0], [l<0]): h(x-ox)+k(y-oy)+l(z-oz)=1 <=> hx+ky+lz = 1 + mn
    m = 1 + mn
    pts = []

    def add(q):
        if not any(abs(r[0] - q[0]) + abs(r[1] - q[1]) + abs(r[2] - q[2]) < 1e-9 for r in pts):
            pts.append(q)
    for i in range(8):
        for b in (1, 2, 4):
            if i & b:
                continue
            A, B = C[i], C[i | b]
            fa, fb = vals[i] - m, vals[i | b] - m
            if abs(fa) < 1e-9:
                add(A)
            if abs(fb) < 1e-9:
                add(B)
            if fa * fb < 0:
                add(tuple(A[j] + (B[j] - A[j]) * fa / (fa - fb) for j in range(3)))
    cen = [sum(q[j] for q in pts) / len(pts) for j in range(3)]
    nn = (h / n, k / n, l / n)
    ax = (1, 0, 0) if abs(nn[0]) < 0.9 else (0, 1, 0)

    def cross(a, b):
        return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])

    def dot(a, b):
        return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    u = cross(nn, ax)
    ul = math.sqrt(dot(u, u))
    u = tuple(x / ul for x in u)
    v = cross(nn, u)
    pts.sort(key=lambda q: math.atan2(dot([q[j] - cen[j] for j in range(3)], v), dot([q[j] - cen[j] for j in range(3)], u)))
    S = [0.0, 0.0, 0.0]
    for i in range(len(pts)):
        cr = cross(pts[i], pts[(i + 1) % len(pts)])
        S = [S[j] + cr[j] for j in range(3)]
    return {"ok": True, "n": n, "d": 1 / n, "m": m, "nv": len(pts), "area": math.sqrt(dot(S, S)) / 2}


VAC_K = 8.62e-5   # 본문이 쓰는 k = 8.62×10⁻⁵ eV/K


def vacancy(T, Qv):
    """평형 공공 분율 exp(−Qv / kT). 뷰어 wgVacState."""
    ex = Qv / (VAC_K * T)
    fr = math.exp(-ex)
    return {"ex": ex, "fr": fr, "lg": math.log10(fr), "inv": 1 / fr}


def resolved_shear(phi, lam, sig):
    """τ_R = σ cosφ cosλ. 뷰어 wgResState."""
    m = math.cos(math.radians(phi)) * math.cos(math.radians(lam))
    return {"m": m, "tau": sig * m, "ok": phi + lam >= 90 - 1e-9}


CUNI_L = pchip([0, 24, 32, 35, 50, 60, 80, 100], [1085, 1220, 1250, 1260, 1320, 1347, 1402, 1455])
CUNI_S = pchip([0, 20, 35, 43, 46, 60, 80, 100], [1085, 1154, 1220, 1250, 1260, 1302, 1373, 1455])


def cuni_lever(c0, T):
    """Cu–Ni 구역과 지렛대 분율. 뷰어 wgCuniState."""
    TL, TS = CUNI_L(c0), CUNI_S(c0)
    r = {"TL": TL, "TS": TS, "CL": math.nan, "Ca": math.nan}
    if T >= TL:
        r.update(reg=0, WL=1.0, Wa=0.0, CL=c0)
    elif T <= TS:
        r.update(reg=2, WL=0.0, Wa=1.0, Ca=c0)
    else:
        r["reg"] = 1
        r["CL"] = bisect_solve(CUNI_L, 0, 100, T)
        r["Ca"] = bisect_solve(CUNI_S, 0, 100, T)
        r["WL"] = (r["Ca"] - c0) / (r["Ca"] - r["CL"])
        r["Wa"] = (c0 - r["CL"]) / (r["Ca"] - r["CL"])
    return r


PB_LIQ_L = pchip([0, 10, 20, 30, 40, 50, 61.9], [327, 302, 280, 262, 240, 218, 183])
PB_LIQ_R = pchip([61.9, 100], [183, 232])
PB_SOL_A = pchip([0, 5, 10, 15, 18.3], [327, 310, 280, 232, 183])
PB_SOLV_A = pchip([2, 2.7, 5, 10, 15, 18.3], [20, 50, 102, 150, 170, 183])
PB_SOL_B = pchip([97.8, 99, 100], [183, 215, 232])
PB_BT, PB_BC = [20, 100, 150, 183], [99.5, 99.4, 99.2, 97.8]
PB_TE, PB_CA, PB_CE, PB_CB = 183, 18.3, 61.9, 97.8


def pbsn_state(c, T):
    """Pb–Sn 구역(0 L · 1 α · 2 β · 3 L+α · 4 L+β · 5 α+β)과 분율. 뷰어 wgPbState."""
    r = {"WL": 0.0, "Wa": 0.0, "Wb": 0.0, "Wp": math.nan, "We": math.nan, "prim": ""}
    lo = hi = math.nan
    TLq = PB_LIQ_L(c) if c <= PB_CE else PB_LIQ_R(c)
    r["TLq"] = TLq
    if T > PB_TE:
        if T >= TLq:
            r["reg"] = 0
        elif c <= PB_CE:
            if c < PB_CA and T <= PB_SOL_A(c):
                r["reg"] = 1
            else:
                r["reg"] = 3
                hi = bisect_solve(PB_LIQ_L, 0, PB_CE, T)
                lo = bisect_solve(PB_SOL_A, 0, PB_CA, T)
        else:
            if c > PB_CB and T <= PB_SOL_B(c):
                r["reg"] = 2
            else:
                r["reg"] = 4
                lo = bisect_solve(PB_LIQ_R, PB_CE, 100, T)
                hi = bisect_solve(PB_SOL_B, PB_CB, 100, T)
    else:
        ca = bisect_solve(PB_SOLV_A, 2, PB_CA, T)
        cb = interp(PB_BT, PB_BC, T)
        if c <= ca:
            r["reg"] = 1
        elif c >= cb:
            r["reg"] = 2
        else:
            r["reg"] = 5
            lo, hi = ca, cb
    wh = (c - lo) / (hi - lo) if not math.isnan(lo) else math.nan
    wl = 1 - wh
    reg = r["reg"]
    if reg == 0:
        r["WL"] = 1.0
    elif reg == 1:
        r["Wa"] = 1.0
    elif reg == 2:
        r["Wb"] = 1.0
    elif reg == 3:
        r["Wa"], r["WL"] = wl, wh
    elif reg == 4:
        r["WL"], r["Wb"] = wl, wh
    else:
        r["Wa"], r["Wb"] = wl, wh
    r["lo"], r["hi"] = lo, hi
    if reg == 3:
        r["Wp"], r["prim"] = r["Wa"], "α"
    elif reg == 4:
        r["Wp"], r["prim"] = r["Wb"], "β"
    elif reg == 5 and PB_CA < c < PB_CB:
        r["prim"] = "α" if c <= PB_CE else "β"
        r["Wp"] = (PB_CE - c) / (PB_CE - PB_CA) if c <= PB_CE else (c - PB_CE) / (PB_CB - PB_CE)
        r["We"] = 1 - r["Wp"]
    return r


def nucleation(dT):
    """ΔT = 100 K 에서 r* = 10 nm · 장벽 1 로 규격화한 r* 와 ΔG*. 뷰어 wgNucState."""
    q = 100 / dT
    return {"rs": 10 * q, "Gs": q * q}


def nucleation_peak(dT):
    """ΔG(r) = 3x² − 2(ΔT/100)x³ (x = r/10 nm) 의 봉우리를 수치로 찾는다 — nucleation() 의 닫힌 식을 독립으로 대조."""
    best = (-1e9, 0.0)
    for i in range(0, 400001):
        r = i * 1e-4
        x = r / 10
        g = 3 * x * x - 2 * (dT / 100) * x ** 3
        if g > best[0]:
            best = (g, r)
    return {"rs": best[1], "Gs": best[0]}


CCT_S = pchip([445, 508, 567, 612, 667, 700], [math.log10(v) for v in (2.3, 2.0, 3.2, 10, 100, 1e4)])
CCT_F = pchip([482, 525, 583, 633, 678], [math.log10(v) for v in (14, 13, 28, 150, 1e4)])
CCT_A, CCT_R, CCT_COARSE = 760.0, 25.0, 600
CCT_RCONV = math.log(702 / 425)


def cct_t(tau, T):
    return tau * math.log((CCT_A - CCT_R) / (T - CCT_R))


def cct_cross(tau, f, lo, hi):
    """hi 에서 0.5 °C 씩 내려가며 처음으로 log t ≥ f(T) 가 되는 온도(없으면 nan). 뷰어 wgCctCross."""
    n = round((hi - lo) / 0.5)
    for i in range(n + 1):
        T = hi - 0.5 * i
        if math.log10(cct_t(tau, T)) >= f(T):
            return T
    return math.nan


def cct_tau_crit():
    return min(10 ** CCT_S(445 + i) / math.log((CCT_A - CCT_R) / (445 + i - CCT_R)) for i in range(256))


def cct_state(lr):
    """연속 냉각 결과(0 마텐자이트 · 1 펄라이트 + 마텐자이트 · 2 미세 펄라이트 · 3 조대 펄라이트). 뷰어 wgCctState."""
    r = 10 ** lr
    tau = 277 / (r * CCT_RCONV)
    tc = cct_tau_crit()
    Ts = cct_cross(tau, CCT_S, 445, 700)
    Tf = cct_cross(tau, CCT_F, 482, 678) if not math.isnan(Ts) else math.nan
    reg = 0 if math.isnan(Ts) else 1 if math.isnan(Tf) else 3 if Tf > CCT_COARSE else 2
    return {"r": r, "tau": tau, "tauc": tc, "rc": 277 / (tc * CCT_RCONV), "Ts": Ts, "Tf": Tf, "reg": reg,
            "ts": cct_t(tau, Ts) if not math.isnan(Ts) else math.nan, "tf": cct_t(tau, Tf) if not math.isnan(Tf) else math.nan}


# 공석강 등온 변태도 곡선 — 교재 그림 판독(±10 °C · 로그 시간 반 칸). 정본은 data/기계재료/ch11-ttt-curve-readings.json, 뷰어 WG_TTT_S · H · F 와 같은 점(회귀가 셋을 대조한다).
TTT_S = [[2.25, 230], [2.21, 250], [2.1, 270], [1.93, 290], [1.72, 310], [1.47, 330], [1.22, 350], [0.96, 370], [0.72, 390], [0.49, 410], [0.31, 430], [0.16, 450], [0.05, 470], [-0.04, 490], [-0.09, 510], [-0.11, 530], [-0.11, 540], [-0.1, 550], [-0.07, 560], [0.0, 580], [0.13, 600], [0.33, 620], [0.6, 639], [0.85, 652], [1.1, 663], [1.35, 672], [1.6, 679], [1.85, 686], [2.1, 691], [2.35, 696], [2.6, 700], [2.85, 703], [3.1, 706], [3.35, 709], [3.6, 711], [3.85, 712], [4.1, 713], [4.35, 714], [4.6, 715], [4.85, 715], [4.95, 715]]
TTT_H = [[3.23, 225], [3.03, 255], [2.93, 265], [2.86, 275], [2.75, 285], [2.69, 295], [2.58, 305], [2.19, 345], [2.06, 355], [2.02, 365], [1.49, 405], [1.43, 415], [1.08, 445], [0.95, 455], [0.78, 475], [0.71, 485], [0.61, 495], [0.56, 505], [0.48, 515], [0.41, 530], [0.39, 540], [0.37, 550], [0.38, 560], [0.5, 593], [0.8, 621], [1.0, 636], [1.1, 640], [1.2, 646], [1.3, 651], [1.4, 655], [1.5, 659], [1.6, 664], [1.7, 665], [1.8, 668], [1.9, 671], [2.0, 673], [2.03, 674]]
TTT_F = [[4.75, 200], [4.56, 210], [4.28, 230], [3.99, 250], [3.69, 270], [3.41, 290], [3.13, 310], [2.86, 330], [2.61, 350], [2.35, 370], [2.11, 390], [1.87, 410], [1.64, 430], [1.43, 450], [1.24, 470], [1.06, 490], [0.91, 510], [0.79, 530], [0.75, 540], [0.72, 550], [0.72, 560], [0.78, 580], [0.92, 600], [1.1, 615], [1.35, 630], [1.6, 642], [1.85, 652], [2.1, 660], [2.35, 667], [2.6, 673], [2.85, 678], [3.1, 682], [3.35, 686], [3.6, 689], [3.85, 691], [4.1, 693], [4.35, 694], [4.6, 694], [4.95, 694]]
TTT_MS, TTT_M50, TTT_M90, TTT_NOSE, TTT_MF = 221, 166, 129, 540, (0.9, 0.5, 0)


def ttt_inv(pts):
    """(log t, T) 점 → T 오름차순(같은 T 는 첫 점만)의 (T 들, log t 들). 뷰어 wgTttInv."""
    xs, ys = [], []
    for lt, T in pts:
        if not xs or T > xs[-1]:
            xs.append(T)
            ys.append(lt)
    return xs, ys


TTT_INV = {"s": ttt_inv(TTT_S), "h": ttt_inv(TTT_H), "f": ttt_inv(TTT_F)}


def ttt_lt(k, T):
    xs, ys = TTT_INV[k]
    return interp(xs, ys, T)


def ttt_state(Th, lt):
    """유지 온도 Th · log10 유지 시간 lt 의 구역(0 아직 오스테나이트 · 1 변태 중 · 2 변태 완료 · 3 Ms 아래 마텐자이트)과 몫. 뷰어 wgTttState."""
    o = {"ls": math.nan, "l5": math.nan, "lf": math.nan, "ts": math.nan, "t5": math.nan, "tf": math.nan, "f": 0.0, "fM": 0.0, "Mq": 1.0, "prod": -1}
    if Th <= TTT_MS:
        o["reg"] = 3
        o["fM"] = interp([TTT_M90, TTT_M50, TTT_MS], list(TTT_MF), Th)
        return o
    o["ls"], o["l5"], o["lf"] = ttt_lt("s", Th), ttt_lt("h", Th), ttt_lt("f", Th)
    o["ts"], o["t5"], o["tf"] = 10 ** o["ls"], 10 ** o["l5"], 10 ** o["lf"]
    o["f"] = 0.0 if lt <= o["ls"] else 1.0 if lt >= o["lf"] else pchip([o["ls"], o["l5"], o["lf"]], [0, 0.5, 1])(lt)
    o["reg"] = 0 if o["f"] <= 0 else 2 if o["f"] >= 1 else 1
    o["Mq"] = 1 - o["f"]
    o["prod"] = 0 if Th >= TTT_NOSE else 1
    return o


# ── 습공기(1 bar · 1 bar 표준 습공기선도) — 뷰어 wgPsyState · wgPsyProc 의 파이썬 짝. 포화압 Hyland-Wexler 물 위 식(증기표와 0.02 % 안).
PSY_P = 100.0


def psy_pg(T):
    import math as _m
    K = T + 273.15
    return _m.exp(-5.8002206e3 / K + 1.3914993 - 4.8640239e-2 * K + 4.1764768e-5 * K * K - 1.4452093e-8 * K ** 3 + 6.5459673 * _m.log(K)) / 1000


def psy_w(T, phi):
    pv = phi * psy_pg(T)
    return 0.622 * pv / (PSY_P - pv)


def _psy_bisect(f, lo, hi):
    for _ in range(80):
        m = (lo + hi) / 2
        lo, hi = (m, hi) if f(m) < 0 else (lo, m)
    return (lo + hi) / 2


def psy_t_on_wb(tw, w):
    ws, hf = psy_w(tw, 1), 4.186 * tw
    hfg = 2501 + 1.82 * tw - hf
    return (1.005 * tw + ws * hfg - w * (2501 - hf)) / (1.005 + 1.82 * w)


def psychro_state(T, w):
    """(T °C, ω) → dict T · w · phi · h · v · tdp · twb. 습구는 단열 포화 온도(교재 식)."""
    pv = PSY_P * w / (0.622 + w)
    return {"T": T, "w": w, "phi": pv / psy_pg(T), "h": 1.005 * T + w * (2501 + 1.82 * T), "v": 0.287 * (T + 273.15) / (PSY_P - pv),
            "tdp": _psy_bisect(lambda t: psy_pg(t) - pv, -40, 60), "twb": _psy_bisect(lambda t: psy_t_on_wb(t, w) - T, -20, T)}


def psychro_process(T, phi_pct, proc, dT, Tc, To, phio):
    """공정 끝 상태(proc 0 이면 None). 열역학 상태량은 창 위 변으로 자르지 않고 정확히 계산한다(시각 클리핑은 뷰어 SVG 전용)."""
    s1 = psychro_state(T, psy_w(T, phi_pct / 100))
    k = round(proc)
    if k == 0:
        return s1, None
    T2, w2 = s1["T"], s1["w"]
    if k == 1:
        T2 = min(T + dT, 50)
    elif k == 2:
        T2 = min(Tc, T)
        if s1["tdp"] > T2:
            w2 = psy_w(T2, 1)
    elif k == 3 and s1["phi"] < 0.9 and phi_pct < 90:
        tw = s1["twb"]
        w2 = _psy_bisect(lambda w: (PSY_P * w / (0.622 + w)) / psy_pg(psy_t_on_wb(tw, w)) - 0.9, s1["w"], psy_w(tw, 1))
        T2 = psy_t_on_wb(tw, w2)
        if T2 < 0:               # 0 °C(빙점 경계)에서 멈춤 — 습구선 위 T = 0 인 ω
            hf = 4.186 * tw
            w2 = (1.005 * tw + psy_w(tw, 1) * (2501 + 1.82 * tw - hf)) / (2501 - hf)
            T2 = 0.0
    elif k == 4:
        o = psychro_state(To, psy_w(To, phio / 100))
        w2 = (s1["w"] + o["w"]) / 2
        T2 = ((s1["h"] + o["h"]) / 2 - 2501 * w2) / (1.005 + 1.82 * w2)
    return s1, psychro_state(T2, w2)


# ── 3배치(2026-12-03) 파이썬 판 — 뷰어 wg*State 와 같은 식(node 대조 · 원형 검산값 대조용) ─────────────

def pole_state(sigma, wd, w):
    """표준 2차계 위쪽 극점 −σ + jωd: ωn · ζ · %OS · Tp · Ts(4/σ) · jω 벡터 d₁ d₂ · |G| dB · ∠G(도). 뷰어 wgPoleState."""
    wn = math.hypot(sigma, wd)
    z = sigma / wn
    d1, d2 = math.hypot(sigma, w - wd), math.hypot(sigma, w + wd)
    ph = -(math.degrees(math.atan2(w - wd, sigma)) + math.degrees(math.atan2(w + wd, sigma)))
    return {"wn": wn, "zeta": z, "os": 100 * math.exp(-z * math.pi / math.sqrt(1 - z * z)), "tp": math.pi / wd, "ts": 4 / sigma,
            "d1": d1, "d2": d2, "db": 20 * math.log10(wn * wn / (d1 * d2)), "ph": ph}


def modes_state(m, k, k2, t_frac):
    """2자유도(두 질량 같음) 모드 진동수와 x₁(0) = 1 운동의 지금 값. 뷰어 wgModesState."""
    w1, w2 = math.sqrt(k / m), math.sqrt((k + 2 * k2) / m)
    dw = w2 - w1
    tw = min(4 * math.pi / dw, 80 * math.pi / w1)
    t = t_frac * tw
    return {"w1": w1, "w2": w2, "dw": dw, "tx": math.pi / dw, "tb": 2 * math.pi / dw, "t": t,
            "x1": 0.5 * (math.cos(w1 * t) + math.cos(w2 * t)), "x2": 0.5 * (math.cos(w1 * t) - math.cos(w2 * t))}


def slip_state(R, vC, s):
    """미끄럼 비율 s 의 바퀴: ω · IC 거리(중심 아래) · 접점 · 맨 위 속도 · 접점 가속도 ω²R. 뷰어 wgSlipState."""
    om = vC * (1 - s) / R
    return {"om": om, "yic": vC / om if om > 1e-9 else float("nan"), "vP": vC - om * R, "vtop": vC + om * R, "aP": om * om * R}


def wall_state(L1, k1, L2, k2, L3, k3, Th, Tc):
    """세 겹 벽(두께 mm): 층 저항 R″ · ΣR″ · q″ · 경계 온도 넷. 뷰어 wgWallState."""
    R = [L1 / 1000 / k1, L2 / 1000 / k2, L3 / 1000 / k3]
    q = (Th - Tc) / sum(R)
    T = [Th]
    for r in R:
        T.append(T[-1] - q * r)
    return {"R": R, "Rt": sum(R), "q": q, "T": T}


def steam_state(lp, lv):
    """P = 10^lp kPa, v = 10^lv: 증기표 A-5 마디 사이 log-log 보간 v_f · v_g, log P 직선 T_sat, 영역(0 압축액 · 1 혼합 · 2 과열), 건도. 뷰어 wgSteamState."""
    S = STEAM["sat"]
    P, v = 10 ** lp, 10 ** lv
    i = 1
    while i < len(S["P"]) - 1 and P > S["P"][i]:
        i += 1
    a = i - 1
    t = (math.log(P) - math.log(S["P"][a])) / (math.log(S["P"][i]) - math.log(S["P"][a]))

    def g(c):
        return math.exp(math.log(S[c][a]) + (math.log(S[c][i]) - math.log(S[c][a])) * t)

    vf, vg = g("vf"), g("vg")
    reg = 0 if v < vf else 2 if v > vg else 1
    return {"P": P, "v": v, "T": S["T"][a] + (S["T"][i] - S["T"][a]) * t, "vf": vf, "vg": vg, "reg": reg,
            "x": (v - vf) / (vg - vf) if reg == 1 else float("nan")}


def einstein_state(NA, NB, q, qA):
    """아인슈타인 고체 둘: Ω_총 = C(q + N − 1, q), 거시상태 확률, 가장 흔한 q_A, 전부 A 확률. math.comb 로 정확히 센다(뷰어는 ln 합)."""
    qa = max(0, min(int(qA), int(q)))
    tot = math.comb(q + NA + NB - 1, q)
    om = [math.comb(a + NA - 1, a) * math.comb(q - a + NB - 1, q - a) for a in range(q + 1)]
    peak = max(range(q + 1), key=lambda a: (om[a], -a))
    return {"tot": tot, "om": om[qa], "cur": om[qa] / tot, "pAll": om[q] / tot, "peak": peak, "lnom": math.log(om[qa])}


def iter_state(a11, a12, b1, a21, a22, b2, method, order, k):
    """반복법(출발 0, 0) k 번 뒤 점 · 참값 차 · 스펙트럼 반지름(가우스-자이델 r, 야코비 √r). 뷰어 wgIterState."""
    A = (a21, a22, b2, a11, a12, b1) if order == 1 else (a11, a12, b1, a21, a22, b2)
    x = y = 0.0
    for _ in range(int(k)):
        nx = (A[2] - A[1] * y) / A[0]
        ny = (A[5] - A[3] * (nx if method == 0 else x)) / A[4]
        x, y = nx, ny
    det = a11 * a22 - a12 * a21
    tx, ty = (b1 * a22 - a12 * b2) / det, (a11 * b2 - b1 * a21) / det
    r = abs(a12 * a21 / (a11 * a22))
    if order == 1:
        r = 1 / r
    rho = r if method == 0 else math.sqrt(r)
    return {"x": x, "y": y, "err": max(abs(x - tx), abs(y - ty)), "rho": rho, "conv": rho < 1}


def alias_state(fs, f):
    """보이는 주파수 f_a = |f − n f_s|, n = round(f/f_s)(JS Math.round 는 .5 를 위로 — 여기도 floor(x + 0.5))."""
    n = math.floor(f / fs + 0.5)
    return {"n": n, "fa": abs(f - n * fs), "fN": fs / 2}


def diff_at(h):
    """f = x³, x = 1 의 앞 · 중앙차분과 오차(배정밀도, 뷰어 wgDiffAt 과 같은 연산 순서)."""
    def f(x):
        return x * x * x
    fw = (f(1 + h) - f(1)) / h
    ce = (f(1 + h) - f(1 - h)) / (2 * h)
    return {"fw": fw, "ce": ce, "efw": abs(fw - 3), "ece": abs(ce - 3)}


def cpk_state(mu, sg, lsl, usl):
    """Cp · Cpk · 규격 밖 ppm(math.erf — 뷰어는 A&S 근사라 ppm 은 0.5 ppm 안에서 맞춘다)."""
    def phi(z):
        return 0.5 * (1 + math.erf(z / math.sqrt(2)))
    return {"cp": (usl - lsl) / (6 * sg), "cpk": min(usl - mu, mu - lsl) / (3 * sg), "ppm": (phi((lsl - mu) / sg) + 1 - phi((usl - mu) / sg)) * 1e6}


def neck_state(n, K, e):
    """σ_T = Kε_Tⁿ: 공학 응력 · 진응력 · 진변형률 · 기울기 · 인장 강도 K nⁿ e⁻ⁿ · 네킹 시작 공학 변형률 eⁿ − 1. 뷰어 wgNeckState."""
    eT = math.log(1 + e)
    sT = K * eT ** n
    return {"s": sT / (1 + e), "sT": sT, "eT": eT, "slope": K * n * eT ** (n - 1), "uts": K * n ** n * math.exp(-n), "eN": math.exp(n) - 1}


def taylor_state(V, n, C, Vref):
    """테일러 V·Tⁿ = C: 수명 T · 거리 V·T · 기준 대비 비 · 속도 2배 수명 비 2^(−1/n). 뷰어 wgTaylorToolState."""
    T, T0 = (C / V) ** (1 / n), (C / Vref) ** (1 / n)
    return {"T": T, "D": V * T, "rT": T / T0, "rD": V * T / (Vref * T0), "dbl": 2 ** (-1 / n)}


def fail_state(sx, sy, txy, Sy):
    """평면응력의 MSS · DE 안전계수(σ₃ 자리 0 포함 정렬). 뷰어 wgFailState."""
    avg, R = (sx + sy) / 2, math.hypot((sx - sy) / 2, txy)
    a, b = avg + R, avg - R
    s1, s2, s3 = sorted((a, b, 0.0), reverse=True)
    vm = math.sqrt(a * a - a * b + b * b)
    return {"a": a, "b": b, "vm": vm, "tmax": (s1 - s3) / 2, "nMSS": Sy / (s1 - s3) if s1 > s3 else math.inf, "nDE": Sy / vm if vm > 0 else math.inf}


def bolt_state(kb, km, Fi, P):
    """볼트 이음: C · F_b · F_m · 분리 하중 P₀ = F_i/(1 − C) · n₀ = P₀/P. 뷰어 wgBoltState."""
    C = kb / (kb + km)
    P0 = Fi / (1 - C)
    sep = P >= P0
    return {"C": C, "Fb": P if sep else Fi + C * P, "Fm": 0.0 if sep else -Fi + (1 - C) * P, "P0": P0, "n0": P0 / P if P > 0 else math.inf, "sep": sep}


def vessel_state(r, t, p):
    """얇은 원통: σ_h = pr/t · σ_L = σ_h/2 · 면 내 τ = σ_h/4 · 절대 τ_max = σ_h/2(바깥 면 σ₃ = 0)."""
    sh = p * r / t
    return {"sh": sh, "sL": sh / 2, "tin": sh / 4, "tabs": sh / 2, "rt": r / t}


# ── 4배치(2026-12-03 fa_template2) 파이썬 판 — 뷰어 wg*State 와 같은 식(node 대조용) ─────────────

TL_U, TL_XS, TL_XMAX, TL_DT, TL_H = 2.0, 1.0, 16.0, 0.02, 0.05


def _tl_v(A, x, t):
    return A * math.sin(2 * math.pi * (x / 6 - t / 4))


def _tl_adv(A, x, y, ta, tb):
    n = max(1, math.ceil((tb - ta) / TL_DT - 1e-9))
    dt, t = (tb - ta) / n, ta
    for _ in range(n):
        k1, k2, k4 = _tl_v(A, x, t), _tl_v(A, x + TL_U * dt / 2, t + dt / 2), _tl_v(A, x + TL_U * dt, t + dt)
        y += dt * (k1 + 4 * k2 + k4) / 6
        x += TL_U * dt
        t += dt
    return x, y


def three_lines_state(A, t):
    """유적선 입자(t = 0 에 (1, 0) 출발)의 지금 자리와 출발점 · 입자 자리의 유선 기울기 v/u. 뷰어 wgTlState(창 절단 없이 끝 시각까지 적분)."""
    x, y, tt = TL_XS, 0.0, 0.0
    while tt < t - 1e-9:
        d = min(TL_H, t - tt)
        x, y = _tl_adv(A, x, y, tt, tt + d)
        tt += d
    return {"xp": x, "yp": y, "s0": _tl_v(A, TL_XS, t) / TL_U, "sp": _tl_v(A, x, t) / TL_U}


NZ_K, NZ_XT, NZ_AIN = 1.4, 0.4, 3.0


def _nz_a(x, Ae):
    return 1 + (NZ_AIN - 1) / NZ_XT ** 2 * (x - NZ_XT) ** 2 if x < NZ_XT else 1 + (Ae - 1) / (1 - NZ_XT) ** 2 * (x - NZ_XT) ** 2


def _nz_ar(M):
    g = NZ_K
    return 1 / M * (2 / (g + 1) * (1 + (g - 1) / 2 * M * M)) ** ((g + 1) / (2 * (g - 1)))


def _nz_pr(M):
    g = NZ_K
    return (1 + (g - 1) / 2 * M * M) ** (-g / (g - 1))


def _nz_m(ar, sup):
    lo, hi = (1.0, 12.0) if sup else (1e-6, 1.0)
    for _ in range(80):
        m = (lo + hi) / 2
        if (_nz_ar(m) < ar) == sup:
            lo = m
        else:
            hi = m
    return (lo + hi) / 2


def _nz_shock(xs, Ae):
    g = NZ_K
    M1 = _nz_m(_nz_a(xs, Ae), True)
    p21 = 1 + 2 * g / (g + 1) * (M1 * M1 - 1)
    M2 = math.sqrt((1 + (g - 1) / 2 * M1 * M1) / (g * M1 * M1 - (g - 1) / 2))
    p02 = p21 * ((1 + (g - 1) / 2 * M2 * M2) / (1 + (g - 1) / 2 * M1 * M1)) ** (g / (g - 1))
    As = _nz_a(xs, Ae) / _nz_ar(M2)
    return {"M1": M1, "p02": p02, "As": As, "pe": p02 * _nz_pr(_nz_m(Ae / As, False))}


def nozzle_state(pb, Ae):
    """수렴-발산 노즐(k 1.4): 임계 배압 PB1 · PB2 · PB3, 영역, 질량유량 비, 충격파 자리 · 앞 마하수 · 정체압 비. 뷰어 wgNzState."""
    g = NZ_K
    Mep = _nz_m(Ae, True)
    PB1, PB3 = _nz_pr(_nz_m(Ae, False)), _nz_pr(Mep)
    PB2 = PB3 * (1 + 2 * g / (g + 1) * (Mep * Mep - 1))
    s = {"PB1": PB1, "PB2": PB2, "PB3": PB3, "xs": math.nan, "M1": math.nan, "p02": 1.0, "mdot": 1.0, "Mt": 1.0}
    if pb >= PB1:
        Me = math.sqrt(2 / (g - 1) * (pb ** (-(g - 1) / g) - 1))
        s["mdot"] = Ae / _nz_ar(Me)
        s["Mt"] = _nz_m(1 / s["mdot"], False)
        s["reg"] = 0
    elif pb > PB2:
        lo, hi = NZ_XT + 1e-6, 1.0
        for _ in range(60):
            mid = (lo + hi) / 2
            if _nz_shock(mid, Ae)["pe"] > pb:
                lo = mid
            else:
                hi = mid
        sh = _nz_shock((lo + hi) / 2, Ae)
        s.update(xs=(lo + hi) / 2, M1=sh["M1"], p02=sh["p02"], reg=1)
    else:
        s["reg"] = 3 if abs(pb - PB3) < 1e-3 else 2 if pb > PB3 else 4
    return s


# 표준 매끄러운/거친 구 항력계수 곡선 판독 점열 — 뷰어 WG_SPH_S · WG_SPH_G 와 같은 값(읽은 경위는 뷰어 주석).
SPH_SMOOTH = [(2.26e4, 0.477), (2.61e4, 0.48), (4e4, 0.492), (6.19e4, 0.504), (1e5, 0.512), (1.52e5, 0.513), (1.79e5, 0.51), (2.43e5, 0.505), (2.8e5, 0.492), (3.07e5, 0.47),
              (3.2e5, 0.452), (3.36e5, 0.428), (3.45e5, 0.403), (3.79e5, 0.13), (3.88e5, 0.107), (4e5, 0.09), (4.18e5, 0.074), (4.45e5, 0.064), (5.3e5, 0.064), (6.06e5, 0.07),
              (7.6e5, 0.084), (1e6, 0.1), (1.31e6, 0.124), (1.92e6, 0.148), (2.8e6, 0.168), (4e6, 0.181)]
SPH_GOLF = [(2.26e4, 0.477), (2.61e4, 0.48), (4e4, 0.477), (4.12e4, 0.468), (4.32e4, 0.446), (4.53e4, 0.404), (4.75e4, 0.36), (4.9e4, 0.335), (5.1e4, 0.294), (5.6e4, 0.258),
            (6.2e4, 0.247), (6.8e4, 0.24), (8.2e4, 0.233), (9.1e4, 0.233), (1.32e5, 0.241), (1.68e5, 0.247), (1.79e5, 0.25), (2.43e5, 0.254), (2.8e5, 0.257)]


def sphere_cd(table, Re):
    """판독 점열의 log Re 직선 보간 — 표 밖은 NaN. 뷰어 wgSphCd."""
    l = math.log10(Re)
    if l < math.log10(table[0][0]) - 1e-9 or l > math.log10(table[-1][0]) + 1e-9:
        return math.nan
    for (r0, c0), (r1, c1) in zip(table, table[1:]):
        a, b = math.log10(r0), math.log10(r1)
        if l <= b + 1e-12:
            return c0 + (c1 - c0) * (l - a) / (b - a)
    return table[-1][1]


def couette_state(U, dpdx_kpa, b_mm, mu):
    """u/U = η + Pη(1 − η), P = −(b²/2μU)dp/dx: P · q · 벽 전단 · 역류 시작 dp/dx(kPa/m). 뷰어 wgCouState."""
    b = b_mm / 1000
    P = -(b * b / (2 * mu * U)) * dpdx_kpa * 1000
    f = lambda e: e + P * e * (1 - e)
    mn = min(0.0, f(1.0))
    es = (1 + P) / (2 * P) if P else -1
    if 0 < es < 1:
        mn = min(mn, f(es))
    return {"P": P, "q": U * b * (0.5 + P / 6), "t0": mu * U * (1 + P) / b, "t1": mu * U * (1 - P) / b, "umin": U * mn, "dpc": 2 * mu * U / (b * b) / 1000}


def mach_state(Ma):
    """sin α = 1/Ma(Ma ≥ 1), α 도."""
    return {"sa": 1 / Ma if Ma >= 1 else math.nan, "al": math.degrees(math.asin(min(1.0, 1 / Ma))) if Ma >= 1 else math.nan}


def fin_state(L_mm, h, k, D_mm, tb):
    """단열 끝단 원형 핀: m · mL · θ(L) · η_f = tanh mL/mL · q_f (지수형 오버플로 안전). 뷰어 wgFinState."""
    D, L = D_mm / 1000, L_mm / 1000
    m = math.sqrt(4 * h / (k * D))
    mL = m * L
    P, Ac = math.pi * D, math.pi * D * D / 4
    e1 = math.exp(-mL) if mL < 700 else 0.0
    e2 = math.exp(-2 * mL) if mL < 350 else 0.0
    thL = tb * (2.0 * e1 / (1.0 + e2))
    th_mL = (1.0 - e2) / (1.0 + e2)
    return {"m": m, "mL": mL, "thL": thL, "eta": th_mL / mL, "qf": math.sqrt(h * P * k * Ac) * tb * th_mL}


def prandtl_state(lpr):
    """δ/δ_t ≈ Pr^(1/3)(표준 열전달 상관식)."""
    Pr = 10 ** lpr
    return {"Pr": Pr, "r": Pr ** (1 / 3), "inv": Pr ** (-1 / 3)}


def phasor_state(A, th1, B, th2, wt):
    """C∠φ = A∠θ₁ + B∠θ₂ 와 ωt 순간값(완전 상쇄 C ≤ 1e-9 시 위상 미정 None). 뷰어 wgPhState."""
    z = A * complex(math.cos(math.radians(th1)), math.sin(math.radians(th1))) + B * complex(math.cos(math.radians(th2)), math.sin(math.radians(th2)))
    C = abs(z)
    if C <= 1e-9:
        C = 0.0
        ph = None
        vs = 0.0
    else:
        ph = math.degrees(math.atan2(z.imag, z.real))
        vs = C * math.cos(math.radians(wt + ph))
    return {"C": C, "ph": ph, "v1": A * math.cos(math.radians(wt + th1)), "v2": B * math.cos(math.radians(wt + th2)), "vs": vs}


_CRAZE_SNAP_U = (0.88, 0.80, 0.72, 0.64, 0.56, 0.48, 0.40, 0.32)


def fracture_snap_stress(mode, u):
    """재료군별 파단 모델(0 열가소성 잔금 · 1 취성 · 2 연성 금속) 정규화 응력 곡선. 뷰어 wgFractureStressAt."""
    x = max(0.0, min(1.0, float(u)))
    if mode == 1:
        if x < 0.30:
            return (x / 0.30) * 92.0
        if x < 0.312:
            return 92.0 * (1.0 - (x - 0.30) / 0.012)
        return 0.0
    if mode == 2:
        if x <= 0.07:
            return (x / 0.07) * 54.0
        if x <= 0.36:
            s = (x - 0.07) / 0.29
            return 54.0 + 28.0 * (1.0 - (1.0 - s) ** 2.2)
        if x <= 0.70:
            sn = (x - 0.36) / 0.34
            return 82.0 - 20.0 * (sn ** 1.55)
        if x < 0.86:
            sf = (x - 0.70) / 0.16
            return 62.0 * (1.0 - (sf ** 1.8))
        return 0.0
    if x <= 0.18:
        return (x / 0.18) * 64.0
    intact, just_stretch = 0, 0.0
    for su in _CRAZE_SNAP_U:
        if x < su:
            intact += 1
            just_stretch += (x - 0.18) / (su - 0.16)
    if not intact:
        return 0.0
    saw_pull = min(1.18, 1.00 + 0.18 * (just_stretch / intact))
    return min(68.0, intact * 8.0 * saw_pull)


def fracture_snap_energy(mode, u):
    """고정 보폭 du=0.002 누적 면적(세라믹 완전 파단 에너지=1.00 정규화 지수). 뷰어 wgFractureEnergyAt."""
    lim = max(0.0, min(1.0, float(u)))
    if lim <= 0.0:
        return 0.0
    du = 0.002
    n = int(lim / du)
    area = 0.0
    for i in range(n):
        u0, u1 = i * du, (i + 1) * du
        area += 0.5 * (fracture_snap_stress(mode, u0) + fracture_snap_stress(mode, u1)) * du
    rem = lim - n * du
    if rem > 1e-12:
        area += 0.5 * (fracture_snap_stress(mode, n * du) + fracture_snap_stress(mode, lim)) * rem
    # 세라믹(mode 1) 완전 파단 면적 = 0.5*92*0.30 + 0.5*92*0.012 = 14.352
    return area / 14.352


def thevenin_state(Vth, Rth, RL):
    """I · V_L · P_L · 효율 · P_L 최대 = V_th²/(4R_th). 뷰어 wgThState."""
    I = Vth / (Rth + RL)
    return {"I": I, "VL": I * RL, "PL": I * I * RL, "eta": RL / (Rth + RL), "Pm": Vth * Vth / (4 * Rth)}


HOLE_A, HOLE_B, HOLE_N, HOLE_ON = 2.6, 1.7, 720, 0.02   # 뷰어 WG_HOLE 과 같은 값(타원 반축 · 사다리꼴 점 수 · 「경로 위」 문턱)


def moving_hole_state(s, x, y):
    """∮_C dz/(z − z0), C = 타원(반축 2.6s · 1.7s, 반시계) 사다리꼴 720 점 합 · ρ · 넘는 축척 s*. 뷰어 wgHoleState."""
    a, b = HOLE_A * s, HOLE_B * s
    rho = math.sqrt(x * x / (a * a) + y * y / (b * b))
    on = abs(rho - 1) < HOLE_ON
    sc = math.sqrt(x * x / (HOLE_A * HOLE_A) + y * y / (HOLE_B * HOLE_B))
    if on:   # 경로 위 — 표본점에 정확히 얹히면 0 으로 나누므로 더하기 전에 돌려준다
        return {"rho": rho, "on": 1, "inside": 1 if rho < 1 else 0, "re": float("nan"), "im": float("nan"), "n": float("nan"), "sc": sc}
    acc = 0j
    for i in range(HOLE_N):
        t = 2 * math.pi * i / HOLE_N
        z = complex(a * math.cos(t) - x, b * math.sin(t) - y)
        acc += complex(-a * math.sin(t), b * math.cos(t)) / z
    acc *= 2 * math.pi / HOLE_N
    return {"rho": rho, "on": 0, "inside": 1 if rho < 1 else 0, "re": acc.real, "im": acc.imag, "n": round(acc.imag / (2 * math.pi)), "sc": sc}


def parallel_pipes_state(D1, D2, L1, L2, f1, f2, K1, Q):
    """병렬 두 배관의 유량 분배 · 속도 · 동일 손실수두 · 저항 R(D cm, L m, Q L/s, g = G_STD)."""
    d1, d2, qt = D1 / 100.0, D2 / 100.0, Q / 1000.0
    c = 8.0 / (math.pi ** 2 * G_STD)
    R1 = c * (f1 * L1 / d1 + K1) / (d1 ** 4)
    R2 = c * (f2 * L2 / d2) / (d2 ** 4)
    r21 = math.sqrt(R1 / R2)
    s1 = 1.0 / (1.0 + r21)
    q1, q2 = qt * s1, qt * (1.0 - s1)
    a1, a2 = math.pi * d1 * d1 / 4.0, math.pi * d2 * d2 / 4.0
    req = 1.0 / (1.0 / math.sqrt(R1) + 1.0 / math.sqrt(R2)) ** 2
    return {
        "R1": R1, "R2": R2, "Req": req, "r21": r21, "s1": s1, "s2": 1.0 - s1,
        "Q1": q1 * 1000.0, "Q2": q2 * 1000.0, "V1": q1 / a1, "V2": q2 / a2,
        "hL": req * qt * qt, "a1": a1 / (a1 + a2), "a2": a2 / (a1 + a2),
    }


def milling_mode_state(mode, D, d, f, u):
    """평밀링 상향(0) vs 하향(1) 절삭 — 접촉각 φ_c · 현재 칩 두께 t(θ) · 최대 t_c(정확/식 24.2 근사) · 진입 l_c."""
    m = 1 if round(mode) else 0
    R = D / 2.0
    de = min(max(d, 0.1), R)
    phic = math.acos(max(-1.0, min(1.0, 1.0 - de / R)))
    uu = min(1.0, max(0.0, u))
    theta = uu * phic if m == 0 else (1.0 - uu) * phic
    return {
        "mode": m, "de": de, "phic": phic, "phicDeg": math.degrees(phic),
        "theta": theta, "thetaDeg": math.degrees(theta),
        "tcur": f * math.sin(theta), "tcex": f * math.sin(phic),
        "tc": 2.0 * f * math.sqrt(de / D), "lc": math.sqrt(de * (D - de)),
        "fySign": 1 if m == 0 else -1, "backlash": 0 if m == 0 else 1,
    }


def milling_approach_state(mode, D, cut, L, vf):
    """밀링 진입 거리 l_c · 과주 l_o · 절삭시간 t(mode 0 평밀링 · 1 정면 중심 · 2 정면 편심)."""
    m = max(0, min(2, round(mode)))
    R = D / 2.0
    eff = min(cut, R) if m == 0 else min(cut, D)
    lc_app = err_pct = t_app = float("nan")
    if m == 0:
        lc = math.sqrt(max(0.0, eff * (D - eff)))
        lo = 0.0
        lc_app = math.sqrt(D * eff)
        err_pct = (lc_app / lc - 1.0) * 100.0 if lc > 1e-9 else 0.0
        t_app = (L + lc_app) / vf
    elif m == 1:
        lc = lo = R
    else:
        lc = math.sqrt(max(0.0, eff * (D - eff))) if eff < R else R
        lo = lc
    total_l = L + lc + lo
    return {
        "mode": m, "R": R, "eff": eff, "lc": lc, "lo": lo,
        "lcApp": lc_app, "errPct": err_pct, "totalL": total_l,
        "tCut": total_l / vf, "tApp": t_app, "sharePct": (lc + lo) / total_l * 100.0,
    }
