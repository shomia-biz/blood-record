// ===== 기본 설정 =====
const TAGS = ["공복", "식전", "식후 2시간", "취침 전", "기타"];
const KEY = "bg_records_v1";
let records = JSON.parse(localStorage.getItem(KEY) || "[]");
let selTag = "공복";
let editId = null;
let rangeDays = 1;
const $ = (id) => document.getElementById(id);

function persist() { localStorage.setItem(KEY, JSON.stringify(records)); }
function toast(msg) { const t = $("toast"); t.textContent = msg; t.className = "show"; setTimeout(() => t.className = "", 2000); }
function pad(n) { return String(n).padStart(2, "0"); }
function toLocalInput(d) { return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function fmt(ts) { const d = new Date(ts); return `${d.getMonth()+1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; }

// 혈당 상태 판정 (정상/주의/위험). 식후는 기준이 더 높음
function level(v, tag) {
  if (v == null) return null;
  if (v < 70) return "bad";
  if (tag === "식후 2시간") return v < 140 ? "ok" : v < 200 ? "warn" : "bad";
  return v < 100 ? "ok" : v < 126 ? "warn" : "bad";
}
const LABEL = { ok: "정상", warn: "주의", bad: "위험" };
function pill(v, tag, prefix) {
  if (v == null) return "";
  const l = level(v, tag);
  return `<span class="pill ${l}">${prefix} ${LABEL[l]}</span>`;
}

// ===== 탭 =====
document.querySelectorAll("nav button").forEach(b => b.onclick = () => {
  document.querySelectorAll("nav button").forEach(x => x.classList.remove("on"));
  document.querySelectorAll(".tab").forEach(x => x.classList.remove("active"));
  b.classList.add("on"); $(b.dataset.t).classList.add("active");
  if (b.dataset.t === "tab-stats") drawStats();
});

// ===== 입력 폼 =====
function renderTags() {
  $("tags").innerHTML = TAGS.map(t => `<button data-t="${t}" class="${t === selTag ? "on" : ""}">${t}</button>`).join("");
  $("tags").querySelectorAll("button").forEach(b => b.onclick = () => { selTag = b.dataset.t; renderTags(); });
}
function updateDiff() {
  const b = parseFloat($("bgm").value), c = parseFloat($("cgm").value);
  $("diff").textContent = (!isNaN(b) && !isNaN(c))
    ? `오차(CGM − 실측): ${c - b > 0 ? "+" : ""}${c - b} mg/dL` : "";
}
$("bgm").oninput = updateDiff; $("cgm").oninput = updateDiff;
$("btnNow").onclick = () => $("dt").value = toLocalInput(new Date());

function resetForm() {
  editId = null; $("bgm").value = ""; $("cgm").value = ""; $("memo").value = "";
  $("dt").value = toLocalInput(new Date()); $("diff").textContent = "";
  $("btnSave").textContent = "저장"; $("btnCancel").classList.add("hidden");
}
$("btnCancel").onclick = resetForm;

$("btnSave").onclick = () => {
  const b = $("bgm").value === "" ? null : Number($("bgm").value);
  const c = $("cgm").value === "" ? null : Number($("cgm").value);
  if (b == null && c == null) return toast("혈당 수치를 하나 이상 입력하세요");
  const ts = new Date($("dt").value).getTime();
  if (isNaN(ts)) return toast("날짜/시간을 확인하세요");
  const rec = { id: editId || Date.now(), ts, bgm: b, cgm: c, tag: selTag, memo: $("memo").value.trim() };
  if (editId) records = records.map(r => r.id === editId ? rec : r); else records.push(rec);
  persist();
  if (!editId && selTag === "식후 2시간") scheduleReminder();
  toast("저장되었습니다"); resetForm(); renderList();
};

// 기록 목록: 최근(3일) / 전체(페이지 넘기기)
let listMode = "recent", page = 0;
const PAGE_SIZE = 6;
let curTotal = 0; // 현재 모드에서 보여줄 전체 건수
document.querySelectorAll("#listMode button").forEach(b => b.onclick = () => {
  document.querySelectorAll("#listMode button").forEach(x => x.classList.remove("on"));
  b.classList.add("on"); listMode = b.dataset.m; page = 0; renderList();
  scrollToList();
});
// "최근 기록 / 전체 기록" 버튼이 화면 위쪽에 보이도록 이동
function scrollToList() {
  const y = $("listMode").getBoundingClientRect().top + window.scrollY + 25;
  window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
}
function goPage(n) { page = n; renderList(); scrollToList(); }
$("pgPrev").onclick = () => goPage(page - 1);
$("pgNext").onclick = () => goPage(page + 1);
// 손가락으로 왼쪽/오른쪽 밀어서 페이지 넘기기
let sx = null, sy = null;
$("list").addEventListener("touchstart", e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
$("list").addEventListener("touchend", e => {
  if (sx == null) return;
  const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
  sx = null;
  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
  const last = Math.max(0, Math.ceil(curTotal / PAGE_SIZE) - 1);
  if (dx < 0 && page < last) goPage(page + 1);
  else if (dx > 0 && page > 0) goPage(page - 1);
});

function renderList() {
  let sorted = [...records].sort((a, b) => b.ts - a.ts);
  if (listMode === "recent") {
    sorted = sorted.slice(0, PAGE_SIZE); // 가장 최근 기록 6건
  }
  curTotal = sorted.length;
  const last = Math.max(0, Math.ceil(sorted.length / PAGE_SIZE) - 1);
  if (page > last) page = last;
  if (page < 0) page = 0;
  $("pager").classList.toggle("hidden", sorted.length === 0);
  $("pgInfo").textContent = `${page + 1} / ${last + 1} 페이지 (총 ${sorted.length}건)`;
  $("pgPrev").disabled = page === 0;
  $("pgNext").disabled = page >= last;
  sorted = sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  $("list").innerHTML = sorted.length ? sorted.map(r => `
    <div class="item">
      <span class="act"><button onclick="editRec(${r.id})">수정</button><button onclick="delRec(${r.id})">삭제</button></span>
      <div>${fmt(r.ts)} · ${r.tag}</div>
      <div class="vals">${r.bgm != null ? "실측 " + r.bgm : ""} ${r.cgm != null ? " CGM " + r.cgm : ""}
        ${r.bgm != null && r.cgm != null ? `<small>(차 ${r.cgm - r.bgm > 0 ? "+" : ""}${r.cgm - r.bgm})</small>` : ""}</div>
      <div>${pill(r.bgm, r.tag, "실측")}${pill(r.cgm, r.tag, "CGM")}</div>
      ${r.memo ? `<div>📝 ${esc(r.memo)}</div>` : ""}
    </div>`).join("") : `<p class='note'>${listMode === "recent" ? "최근 3일간 기록이 없습니다." : "아직 기록이 없습니다."}</p>`;
}
function esc(s) { return s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
window.delRec = (id) => { if (confirm("이 기록을 삭제할까요?")) { records = records.filter(r => r.id !== id); persist(); renderList(); } };
window.editRec = (id) => {
  const r = records.find(x => x.id === id); if (!r) return;
  editId = id; selTag = r.tag; renderTags();
  $("dt").value = toLocalInput(new Date(r.ts));
  $("bgm").value = r.bgm ?? ""; $("cgm").value = r.cgm ?? ""; $("memo").value = r.memo;
  updateDiff(); $("btnSave").textContent = "수정 저장"; $("btnCancel").classList.remove("hidden");
  window.scrollTo(0, 0);
};

// ===== 통계 =====
document.querySelectorAll("#range button").forEach(b => b.onclick = () => {
  document.querySelectorAll("#range button").forEach(x => x.classList.remove("on"));
  b.classList.add("on"); rangeDays = Number(b.dataset.d); drawStats();
});

function stat(arr) {
  if (!arr.length) return ["-", "-", "-"];
  return [Math.round(arr.reduce((a, b) => a + b, 0) / arr.length), Math.max(...arr), Math.min(...arr)];
}

function drawStats() {
  const end = Date.now(), start = end - rangeDays * 86400000;
  const data = records.filter(r => r.ts >= start).sort((a, b) => a.ts - b.ts);
  const B = data.filter(r => r.bgm != null), C = data.filter(r => r.cgm != null);

  // 요약 표
  const sb = stat(B.map(r => r.bgm)), sc = stat(C.map(r => r.cgm));
  const both = data.filter(r => r.bgm != null && r.cgm != null);
  const avgDiff = both.length ? (both.reduce((a, r) => a + (r.cgm - r.bgm), 0) / both.length).toFixed(1) : "-";
  $("summary").innerHTML = `<table><tr><th></th><th>평균</th><th>최고</th><th>최저</th></tr>
    <tr><td>실측</td><td>${sb[0]}</td><td>${sb[1]}</td><td>${sb[2]}</td></tr>
    <tr><td>CGM</td><td>${sc[0]}</td><td>${sc[1]}</td><td>${sc[2]}</td></tr></table>
    <p>기록 ${data.length}건 · 평균 오차(CGM−실측): <b>${avgDiff}</b> mg/dL</p>`;

  chartState = { B, C, start, end };
  drawChart(null);
}

// ---- 그래프 그리기 (선택된 점이 있으면 강조) ----
let chartState = null, chartPts = [];
function drawChart(sel) {
  const { B, C, start, end } = chartState;
  const cv = $("chart"), g = cv.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const cssW = Math.max(280, cv.parentElement.clientWidth - 36), cssH = 280;
  cv.width = cssW * dpr; cv.height = cssH * dpr;
  cv.style.width = cssW + "px"; cv.style.height = cssH + "px";
  g.scale(dpr, dpr);
  const W = cssW, H = cssH, L = 34, R = 12, T = 12, Bt = 28;
  const font = "-apple-system,'Noto Sans KR',sans-serif";

  const vals = [...B.map(r => r.bgm), ...C.map(r => r.cgm)];
  const yMin = 40, yMax = Math.ceil(Math.max(220, ...vals, 0) / 20) * 20 + 10;
  const X = t => L + (t - start) / (end - start) * (W - L - R);
  const Y = v => T + (1 - (v - yMin) / (yMax - yMin)) * (H - T - Bt);

  // 1) 정상/주의/위험 배경 띠
  const zones = [[yMin, 70, "rgba(239,68,68,.10)"], [70, 100, "rgba(16,185,129,.13)"],
                 [100, 126, "rgba(245,158,11,.13)"], [126, yMax, "rgba(239,68,68,.08)"]];
  zones.forEach(([a, b, col]) => { g.fillStyle = col; g.fillRect(L, Y(b), W - L - R, Y(a) - Y(b)); });

  // 2) 가로 점선 눈금 + 숫자
  g.font = `11px ${font}`; g.textAlign = "right"; g.fillStyle = "#9a98b4";
  g.strokeStyle = "rgba(122,120,150,.35)"; g.lineWidth = 1; g.setLineDash([3, 4]);
  [70, 100, 126, 200].forEach(v => {
    if (v >= yMax) return;
    g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(W - R, Y(v)); g.stroke();
    g.fillText(v, L - 6, Y(v) + 4);
  });
  g.setLineDash([]);

  // 3) 아래쪽 날짜/시간 글자
  g.textAlign = "center";
  for (let i = 0; i <= 4; i++) {
    const t = start + (end - start) * i / 4, d = new Date(t);
    g.fillText(rangeDays === 1 ? `${pad(d.getHours())}시` : `${d.getMonth() + 1}/${d.getDate()}`, X(t), H - 8);
  }

  chartPts = [];
  const series = [[B, "bgm", "#f43f5e", "실측"], [C, "cgm", "#6366f1", "CGM"]];
  series.forEach(([list, key, col, name]) => {
    if (!list.length) return;
    const pts = list.map(r => ({ x: X(r.ts), y: Y(r[key]), v: r[key], r, name, col }));
    chartPts.push(...pts);
    // 부드러운 곡선
    g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      const mx = (pts[i - 1].x + pts[i].x) / 2, my = (pts[i - 1].y + pts[i].y) / 2;
      g.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, mx, my);
    }
    g.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    g.strokeStyle = col; g.lineWidth = 2.5; g.lineJoin = "round"; g.lineCap = "round"; g.stroke();
    // 점 (흰 테두리)
    pts.forEach(p => {
      g.beginPath(); g.arc(p.x, p.y, 4.5, 0, 7); g.fillStyle = "#fff"; g.fill();
      g.beginPath(); g.arc(p.x, p.y, 3, 0, 7); g.fillStyle = col; g.fill();
    });
  });

  if (!chartPts.length) {
    g.fillStyle = "#9a98b4"; g.font = `15px ${font}`; g.textAlign = "center";
    g.fillText("이 기간의 기록이 없습니다", W / 2, H / 2);
    $("tip").textContent = ""; return;
  }

  // 4) 선택한 점 강조
  if (sel) {
    g.strokeStyle = sel.col; g.globalAlpha = .35; g.lineWidth = 1;
    g.beginPath(); g.moveTo(sel.x, T); g.lineTo(sel.x, H - Bt); g.stroke(); g.globalAlpha = 1;
    g.beginPath(); g.arc(sel.x, sel.y, 8, 0, 7); g.fillStyle = sel.col + "33"; g.fill();
    g.beginPath(); g.arc(sel.x, sel.y, 5.5, 0, 7); g.fillStyle = "#fff"; g.fill();
    g.beginPath(); g.arc(sel.x, sel.y, 3.8, 0, 7); g.fillStyle = sel.col; g.fill();
    $("tip").innerHTML = `<b style="color:${sel.col}">${sel.name} ${sel.v}</b> mg/dL · ${fmt(sel.r.ts)} · ${sel.r.tag}`;
  } else {
    $("tip").textContent = "그래프의 점을 누르면 자세한 값이 보입니다";
  }
}
function pickPoint(e) {
  const rc = $("chart").getBoundingClientRect(), x = e.clientX - rc.left, y = e.clientY - rc.top;
  let best = null, bd = 1e9;
  chartPts.forEach(p => { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = p; } });
  return best && bd < 28 * 28 ? best : null;
}
function showBubble(p) {
  const b = $("bubble");
  if (!p) { b.style.display = "none"; return; }
  b.innerHTML = `<b style="color:${p.name === "실측" ? "#fda4af" : "#a5b4fc"}">${p.name} ${p.v}</b> mg/dL<br>${fmt(p.r.ts)} · ${p.r.tag}`;
  b.style.display = "block";
  b.style.left = Math.min(Math.max(p.x, 70), $("chart").clientWidth - 70) + "px";
  b.style.top = (p.y - 12) + "px";
  if (p.y < 60) { b.style.transform = "translate(-50%,16px)"; b.style.top = p.y + "px"; } else b.style.transform = "translate(-50%,-100%)";
}
let hoverPt = null;
$("chart").addEventListener("pointermove", (e) => {
  if (!chartPts.length) return;
  const p = pickPoint(e);
  if (p !== hoverPt) { hoverPt = p; drawChart(p); }
  showBubble(p);
  $("chart").style.cursor = p ? "pointer" : "default";
});
$("chart").addEventListener("pointerleave", () => { hoverPt = null; showBubble(null); if (chartState) drawChart(null); });
$("chart").addEventListener("pointerdown", (e) => {
  if (!chartPts.length) return;
  const p = pickPoint(e); hoverPt = p; drawChart(p); showBubble(p);
  if (e.pointerType !== "mouse" && p) setTimeout(() => { if (hoverPt === p) showBubble(null); }, 2500); // 터치는 잠시 후 사라짐
});
window.addEventListener("resize", () => { if (chartState && $("tab-stats").classList.contains("active")) drawChart(null); });

// ===== 알림 (앱이 열려 있을 때 동작하는 로컬 알림) =====
$("btnPerm").onclick = async () => {
  if (!("Notification" in window)) return toast("이 브라우저는 알림을 지원하지 않습니다");
  const p = await Notification.requestPermission();
  toast(p === "granted" ? "알림이 허용되었습니다" : "알림이 거부되었습니다");
};
$("remMin").value = localStorage.getItem("bg_remMin") || 120;
$("remMin").onchange = () => localStorage.setItem("bg_remMin", $("remMin").value);

function scheduleReminder() {
  const min = Number($("remMin").value) || 120;
  const at = Date.now() + min * 60000;
  const list = JSON.parse(localStorage.getItem("bg_rem") || "[]"); list.push(at);
  localStorage.setItem("bg_rem", JSON.stringify(list));
  toast(`${min}분 뒤 알림 예약`);
}
function checkReminders() {
  const list = JSON.parse(localStorage.getItem("bg_rem") || "[]"), now = Date.now();
  const due = list.filter(t => t <= now), rest = list.filter(t => t > now);
  if (!due.length) return;
  localStorage.setItem("bg_rem", JSON.stringify(rest));
  const msg = "식후 혈당을 측정할 시간입니다";
  if ("Notification" in window && Notification.permission === "granted") {
    navigator.serviceWorker?.getRegistration().then(reg =>
      reg ? reg.showNotification("🩸 혈당 측정", { body: msg, icon: "icon.svg" }) : new Notification("🩸 혈당 측정", { body: msg }));
  }
  toast(msg);
}
setInterval(checkReminders, 30000); checkReminders();

// ===== 내보내기 =====
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
}
$("btnCsv").onclick = () => {
  const rows = [["시각", "실측", "CGM", "오차", "시점", "메모"]];
  [...records].sort((a, b) => a.ts - b.ts).forEach(r => rows.push([
    toLocalInput(new Date(r.ts)).replace("T", " "), r.bgm ?? "", r.cgm ?? "",
    r.bgm != null && r.cgm != null ? r.cgm - r.bgm : "", r.tag, '"' + r.memo.replace(/"/g, '""') + '"']));
  download("blood_glucose.csv", "\uFEFF" + rows.map(r => r.join(",")).join("\n"), "text/csv");
};
// 따옴표 안의 쉼표/줄바꿈까지 처리하는 CSV 읽기
function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// 기존 엑셀 양식(가로형) 불러오기
// 열: 날짜 | 시간 | 실측 | CGM | 시간(or 메모) | 실측 | CGM | 시간(or 메모) | 실측 | CGM
function importWide(text) {
  const rows = parseCsv(text);
  const now = new Date();
  let curDate = null, n = 0;
  const num = (s) => /^\d{1,3}$/.test((s || "").trim()) ? Number(s.trim()) : null;
  const tm = (s) => { const m = (s || "").replace(";", ":").match(/^\s*(\d{1,2}):(\d{2})/); return m ? [Number(m[1]), Number(m[2])] : null; };
  rows.forEach(c => {
    const d = (c[0] || "").trim().match(/^(\d{1,2})\/(\d{1,2})$/);
    if (d) {
      const mo = Number(d[1]), da = Number(d[2]);
      curDate = { y: mo > now.getMonth() + 1 ? now.getFullYear() - 1 : now.getFullYear(), mo, da };
    } else if (!curDate || (c[0] || "").trim() !== "") { if ((c[0] || "").trim() !== "") curDate = null; }
    if (!curDate) return;
    const notes = [];
    const groups = [[1, 2, 3, 7, "공복"], [4, 5, 6, 20, "취침 전"], [7, 8, 9, 22, "취침 전"]];
    const made = [];
    groups.forEach(([ti, bi, ci, defH, tag], gi) => {
      const t = tm(c[ti]);
      if (!t && (c[ti] || "").trim() && gi > 0 && (c[ti] || "").trim()) notes.push(c[ti].trim());
      if (!t && gi === 0 && (c[ti] || "").trim()) notes.push(c[ti].trim());
      const b = num(c[bi]), g = num(c[ci]);
      [[bi, b], [ci, g]].forEach(([i, v]) => { const s = (c[i] || "").trim(); if (v == null && s) notes.push((i === bi ? "실측: " : "CGM: ") + s); });
      if (b == null && g == null) return;
      const [h, m] = t || [defH, 0];
      const dt = new Date(curDate.y, curDate.mo - 1, curDate.da, h, m);
      if (gi > 0 && h < 6) dt.setDate(dt.getDate() + 1); // 자정 넘긴 시간
      let useTag = tag;
      if (gi === 0 && h >= 10) useTag = "기타";
      if (gi > 0 && h < 18 && h >= 6) useTag = "기타";
      made.push({ id: dt.getTime() + gi, ts: dt.getTime(), bgm: b, cgm: g, tag: useTag, memo: "" });
    });
    if (made.length && notes.length) made[made.length - 1].memo = notes.join(" / ");
    made.forEach(r => {
      if (records.some(x => x.ts === r.ts)) return;
      records.push(r); n++;
    });
  });
  return n;
}

$("fileCsv").onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  const buf = await f.arrayBuffer();
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); }
  catch { text = new TextDecoder("euc-kr").decode(buf); } // 엑셀 기본 CSV(한글 ANSI)
  text = text.replace(/^\uFEFF/, "");
  if (!text.startsWith("시각")) {
    const cnt = importWide(text);
    persist(); renderList(); e.target.value = "";
    return toast(`${cnt}건 불러옴 (기존 엑셀 양식)`);
  }
  let n = 0;
  text.split(/\r?\n/).slice(1).forEach(line => {
    const m = line.match(/^(\d{4}-\d\d-\d\d \d\d:\d\d),([^,]*),([^,]*),([^,]*),([^,]*),(.*)$/);
    if (!m) return;
    const ts = new Date(m[1].replace(" ", "T")).getTime();
    if (records.some(r => r.ts === ts)) return;
    records.push({ id: ts + n, ts, bgm: m[2] === "" ? null : Number(m[2]), cgm: m[3] === "" ? null : Number(m[3]),
      tag: m[5], memo: m[6].replace(/^"|"$/g, "").replace(/""/g, '"') }); n++;
  });
  persist(); renderList(); toast(`${n}건 복원됨`);
};
// PDF: 보고서 화면을 열고 인쇄 대화상자에서 'PDF로 저장' 선택
$("btnPdf").onclick = () => {
  const rows = [...records].sort((a, b) => a.ts - b.ts).map(r =>
    `<tr><td>${fmt(r.ts)}</td><td>${r.bgm ?? ""}</td><td>${r.cgm ?? ""}</td><td>${r.bgm != null && r.cgm != null ? r.cgm - r.bgm : ""}</td><td>${r.tag}</td><td>${esc(r.memo)}</td></tr>`).join("");
  const B = stat(records.filter(r => r.bgm != null).map(r => r.bgm)), C = stat(records.filter(r => r.cgm != null).map(r => r.cgm));
  const w = window.open("", "_blank");
  if (!w) return toast("팝업을 허용해주세요");
  w.document.write(`<meta charset=utf-8><title>혈당 리포트</title><style>body{font-family:sans-serif}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:4px;font-size:12px;text-align:center}</style>
  <h2>혈당 리포트 (${new Date().toLocaleDateString()})</h2>
  <p>실측 평균 ${B[0]} / 최고 ${B[1]} / 최저 ${B[2]}<br>CGM 평균 ${C[0]} / 최고 ${C[1]} / 최저 ${C[2]}</p>
  <table><tr><th>시각</th><th>실측</th><th>CGM</th><th>오차</th><th>시점</th><th>메모</th></tr>${rows}</table>`);
  w.document.close(); setTimeout(() => w.print(), 300);
};

// ===== 시작 =====
renderTags(); resetForm(); renderList();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
