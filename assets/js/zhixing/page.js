// 知行合一页（ADR-0017）：潜意识冰山模拟器 + 转化曲线 + 五步功夫 / 七日入门勾选。
// 模拟器是示意模型，不是测量；参数与勾选属界面偏好，存 xinfa.js（非训练数据）。

import { initSoundToggle } from '../ui.js';
import { bell } from '../audio.js';
import {
	xfRead,
	xfWrite,
	bindRange,
	bindChecks,
	paintRing,
	initReveal,
	downloadJSON,
	downloadBlob,
	stamp,
} from '../xinfa.js';

initSoundToggle();
initReveal();

const DEFAULTS = {
	reps: 3,
	minutes: 8,
	aware: 40,
	noise: 55,
	delay: 7,
	grit: 2,
	days: 30,
	seal: true,
	particles: true,
	quality: 'mid',
};

const saved = xfRead('zhixing', { sim: DEFAULTS, steps: [], week: [] });
const p = { ...DEFAULTS, ...(saved.sim || {}) };

// 存档是外部输入：数值一律夹回控件量程，坏值不至于把曲线画成 NaN
for (const key of ['reps', 'minutes', 'aware', 'noise', 'delay', 'grit', 'days']) {
	const el = document.getElementById(`in-${key}`);
	const v = Number(p[key]);
	p[key] = Number.isFinite(v)
		? Math.min(Number(el.max), Math.max(Number(el.min), Math.round(v)))
		: DEFAULTS[key];
}
p.seal = Boolean(p.seal);
p.particles = Boolean(p.particles);
if (!['low', 'mid', 'high'].includes(p.quality)) p.quality = 'mid';

// 写入节流：滑块每帧都在动，别每次都碰 localStorage
let saveTimer = 0;
function save() {
	clearTimeout(saveTimer);
	saveTimer = setTimeout(() => xfWrite('zhixing', { sim: { ...p } }), 260);
}

// ---------- 示意模型 ----------
// 重复 × 觉察 × 低干扰 × 快反馈 × 立志 → 一条饱和学习曲线。
// 自动化滞后于真知（身体比脑子慢），内耗随自动化消退。
function model(t) {
	const hours = (p.reps * p.minutes) / 60;
	const k = (0.16 * hours * (0.35 + p.aware / 100) * (1 - 0.62 * (p.noise / 100))) / p.grit;
	const rate = k * (1 / (1 + p.delay / 12)) * (p.seal ? 1.25 : 0.85);
	const z = 1 - Math.exp(-rate * t);
	const a = 1 - Math.exp(-rate * t * 0.62);
	const n = (0.3 + 0.7 * (p.noise / 100)) * (1 - a) * (1 - 0.45 * (p.aware / 100));
	return { z: z * 100, a: a * 100, n: n * 100 };
}

// ---------- 控件 ----------
const SLIDERS = [
	['reps', '次'],
	['minutes', '分'],
	['aware', '%'],
	['noise', '%'],
	['delay', '天'],
	['grit', '档'],
	['days', '天'],
];

const inputs = {};
for (const [key, unit] of SLIDERS) {
	const el = document.getElementById(`in-${key}`);
	const out = document.getElementById(`val-${key}`);
	inputs[key] = el;
	el.value = String(p[key]);
	const paint = () => {
		out.textContent = `${p[key]} ${unit}`;
	};
	bindRange(el, (v) => {
		p[key] = v;
		paint();
		refresh();
		save();
	});
	paint();
}

const sealEl = document.getElementById('in-seal');
const partEl = document.getElementById('in-particles');
const qualEl = document.getElementById('in-quality');
sealEl.checked = p.seal;
partEl.checked = p.particles;
qualEl.value = p.quality;

sealEl.addEventListener('change', () => {
	p.seal = sealEl.checked;
	refresh();
	save();
});
partEl.addEventListener('change', () => {
	p.particles = partEl.checked;
	if (!p.particles) particles.length = 0;
	save();
});
qualEl.addEventListener('change', () => {
	p.quality = qualEl.value;
	resize();
	save();
});

function syncInputs() {
	for (const [key, unit] of SLIDERS) {
		inputs[key].value = String(p[key]);
		inputs[key].style.setProperty(
			'--fill',
			`${((p[key] - Number(inputs[key].min)) / (Number(inputs[key].max) - Number(inputs[key].min))) * 100}%`
		);
		document.getElementById(`val-${key}`).textContent = `${p[key]} ${unit}`;
	}
	sealEl.checked = p.seal;
	partEl.checked = p.particles;
	qualEl.value = p.quality;
}

document.getElementById('zx-reset').addEventListener('click', () => {
	Object.assign(p, DEFAULTS);
	syncInputs();
	resize();
	refresh();
	save();
});

document.getElementById('zx-random').addEventListener('click', () => {
	const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
	p.reps = ri(0, 12);
	p.minutes = ri(1, 30);
	p.aware = ri(0, 100);
	p.noise = ri(0, 100);
	p.delay = ri(0, 30);
	p.grit = ri(1, 5);
	p.days = ri(7, 120);
	p.seal = Math.random() < 0.6;
	syncInputs();
	refresh();
	save();
});

// ---------- 读数与曲线 ----------
const outZ = document.getElementById('zx-out-z');
const outA = document.getElementById('zx-out-a');
const outN = document.getElementById('zx-out-n');
const lgZ = document.getElementById('lg-z');
const lgA = document.getElementById('lg-a');
const lgN = document.getElementById('lg-n');
const curve = document.getElementById('zx-curve');

const C = { z: '#c9922a', a: '#9e3b2e', n: '#3a4160' };

function drawCurve() {
	const L = 42;
	const R = 88;
	const T = 16;
	const B = 34;
	const W = 620 - L - R;
	const H = 230 - T - B;
	const x = (t) => L + (t / p.days) * W;
	const y = (v) => T + (1 - v / 100) * H;
	const N = 64;
	const pts = { z: [], a: [], n: [] };
	for (let i = 0; i <= N; i++) {
		const t = (i / N) * p.days;
		const m = model(t);
		pts.z.push([x(t), y(m.z)]);
		pts.a.push([x(t), y(m.a)]);
		pts.n.push([x(t), y(m.n)]);
	}
	const path = (arr) => arr.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(' ');
	const end = model(p.days);

	let grid = '';
	for (const v of [0, 25, 50, 75, 100]) {
		grid += `<line x1="${L}" y1="${y(v).toFixed(1)}" x2="${L + W}" y2="${y(v).toFixed(1)}" stroke="#dde3f0" stroke-width="1"${v === 0 ? '' : ' stroke-dasharray="3 4"'} />`;
		grid += `<text x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#7b85a1" font-family="Bahnschrift, DIN Alternate, sans-serif">${v}</text>`;
	}
	let ticks = '';
	for (const t of [0, Math.round(p.days / 2), p.days]) {
		ticks += `<text x="${x(t).toFixed(1)}" y="${T + H + 20}" text-anchor="middle" font-size="11" fill="#7b85a1" font-family="Bahnschrift, DIN Alternate, sans-serif">${t}</text>`;
	}
	const area = `${path(pts.z)} L${(L + W).toFixed(1)} ${y(0).toFixed(1)} L${L} ${y(0).toFixed(1)} Z`;

	curve.innerHTML = `
		<defs>
			<linearGradient id="zx-area" x1="0" y1="0" x2="0" y2="1">
				<stop offset="0%" stop-color="#e0a92e" stop-opacity="0.3" />
				<stop offset="100%" stop-color="#e0a92e" stop-opacity="0.02" />
			</linearGradient>
		</defs>
		${grid}
		<path d="${area}" fill="url(#zx-area)" />
		<path d="${path(pts.n)}" fill="none" stroke="${C.n}" stroke-width="2.4" stroke-dasharray="2 4" stroke-linecap="round" />
		<path d="${path(pts.a)}" fill="none" stroke="${C.a}" stroke-width="2.6" stroke-dasharray="7 4" stroke-linecap="round" />
		<path d="${path(pts.z)}" fill="none" stroke="${C.z}" stroke-width="3" stroke-linecap="round" />
		<circle cx="${(L + W).toFixed(1)}" cy="${y(end.z).toFixed(1)}" r="4" fill="${C.z}" />
		<circle cx="${(L + W).toFixed(1)}" cy="${y(end.a).toFixed(1)}" r="3.4" fill="${C.a}" />
		<circle cx="${(L + W).toFixed(1)}" cy="${y(end.n).toFixed(1)}" r="3.4" fill="${C.n}" />
		<text x="${L + W + 10}" y="${(y(end.z) + 4).toFixed(1)}" font-size="12.5" font-weight="700" fill="${C.z}">真知 ${Math.round(end.z)}%</text>
		<text x="${L + W + 10}" y="${(y(end.a) + 4).toFixed(1)}" font-size="12.5" font-weight="700" fill="${C.a}">自动 ${Math.round(end.a)}%</text>
		<text x="${L + W + 10}" y="${(y(end.n) + 4).toFixed(1)}" font-size="12.5" font-weight="700" fill="${C.n}">内耗 ${Math.round(end.n)}%</text>
		${ticks}
		<text x="${L + W}" y="${T + H + 32}" text-anchor="end" font-size="11" fill="#7b85a1">打磨天数</text>
	`;
}

let zTarget = 0;
const phaseEl = document.getElementById('zx-phase');
function refresh() {
	const m = model(p.days);
	zTarget = m.z / 100;
	outZ.textContent = `${Math.round(m.z)}%`;
	outA.textContent = `${Math.round(m.a)}%`;
	outN.textContent = `${Math.round(m.n)}%`;
	lgZ.textContent = `${Math.round(m.z)}%`;
	lgA.textContent = `${Math.round(m.a)}%`;
	lgN.textContent = `${Math.round(m.n)}%`;
	phaseEl.textContent =
		m.z < 30
			? '道理浮在水面：你还得说服自己，一松劲就掉回去。'
			: m.z < 70
				? '正在压进潜意识：开始不用想起就能做，但还会反复。'
				: '已成本能：不做就难受——这就是知行合一的样子。';
	drawCurve();
}

// ---------- 冰山舞台：一个 rAF 循环 ----------
const cv = document.getElementById('zx-canvas');
const g = cv.getContext('2d');
const FONT = '-apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
const QUAL = {
	low: { dpr: 1, cap: 34, bubbles: 5, caustics: false, glow: false },
	mid: { dpr: 1.5, cap: 76, bubbles: 10, caustics: true, glow: true },
	high: { dpr: 2, cap: 150, bubbles: 18, caustics: true, glow: true },
};

let W = 720;
let H = 366;
let particles = [];
let bubbles = [];
let spawnAcc = 0;
let zDraw = 0;
let clock = 0;
let last = 0;
let raf = 0;

function resize() {
	const q = QUAL[p.quality] || QUAL.mid;
	const r = cv.getBoundingClientRect();
	W = Math.max(240, Math.round(r.width || 720));
	H = Math.max(200, Math.round(r.height || 366));
	const dpr = Math.min(window.devicePixelRatio || 1, q.dpr);
	cv.width = Math.round(W * dpr);
	cv.height = Math.round(H * dpr);
	g.setTransform(dpr, 0, 0, dpr, 0, 0);
	bubbles = Array.from({ length: q.bubbles }, () => ({
		x: Math.random() * W,
		y: H * (0.45 + Math.random() * 0.55),
		r: 1 + Math.random() * 2.6,
		v: 5 + Math.random() * 13,
	}));
}

function rr(x, y, w, h, r) {
	g.beginPath();
	g.moveTo(x + r, y);
	g.arcTo(x + w, y, x + w, y + h, r);
	g.arcTo(x + w, y + h, x, y + h, r);
	g.arcTo(x, y + h, x, y, r);
	g.arcTo(x, y, x + w, y, r);
	g.closePath();
}

function spawn() {
	const aware = Math.random() < p.aware / 100;
	particles.push({
		x: W * (0.12 + Math.random() * 0.76),
		y: -8,
		vx: (Math.random() - 0.5) * 12,
		vy: 22 + Math.random() * 34,
		r: 1.8 + Math.random() * 2.6,
		aware,
		life: 1,
		seed: Math.random() * 6.28,
	});
}

function frame(ts) {
	raf = requestAnimationFrame(frame);
	if (!last) last = ts;
	const dt = Math.min(0.05, (ts - last) / 1000);
	last = ts;
	clock += dt;

	const q = QUAL[p.quality] || QUAL.mid;
	const waterY = H * 0.36;
	zDraw += (zTarget - zDraw) * (1 - Math.exp(-dt * 3.4));

	const bw = Math.min(W * 0.46, 292);
	const bh = H * 0.24;
	const bx = (W - bw) / 2;
	const by = H * 0.055 + H * 0.5 * zDraw;

	// 天空：宣纸
	const sky = g.createLinearGradient(0, 0, 0, waterY);
	sky.addColorStop(0, '#fdfaf3');
	sky.addColorStop(1, '#f1e7d3');
	g.fillStyle = sky;
	g.fillRect(0, 0, W, waterY);
	g.strokeStyle = 'rgb(156 107 18 / 0.07)';
	g.lineWidth = 1;
	for (let x = 13; x < W; x += 26) {
		g.beginPath();
		g.moveTo(x, 0);
		g.lineTo(x, waterY);
		g.stroke();
	}

	// 水下：玄墨
	const deep = g.createLinearGradient(0, waterY, 0, H);
	deep.addColorStop(0, '#2c3352');
	deep.addColorStop(1, '#12162a');
	g.fillStyle = deep;
	g.fillRect(0, waterY, W, H - waterY);

	// 潜意识里的金色光晕：真知越多越亮
	if (q.glow) {
		const gl = g.createRadialGradient(bx + bw / 2, by + bh / 2, 4, bx + bw / 2, by + bh / 2, bw * 0.95);
		gl.addColorStop(0, `rgb(224 169 46 / ${0.34 * zDraw})`);
		gl.addColorStop(1, 'rgb(224 169 46 / 0)');
		g.fillStyle = gl;
		g.fillRect(0, waterY, W, H - waterY);
	}

	// 水下光纹
	if (q.caustics) {
		g.save();
		g.globalCompositeOperation = 'lighter';
		for (let i = 0; i < 4; i++) {
			const yy = waterY + 16 + i * ((H - waterY) / 5);
			g.strokeStyle = `rgb(159 176 232 / ${0.05 + 0.02 * Math.sin(clock * 0.7 + i)})`;
			g.lineWidth = 7 - i;
			g.beginPath();
			for (let x = 0; x <= W; x += 12) {
				const y = yy + Math.sin(x * 0.017 + clock * 0.6 + i * 1.3) * 5;
				x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
			}
			g.stroke();
		}
		g.restore();
	}

	// 气泡
	g.fillStyle = 'rgb(200 214 255 / 0.16)';
	for (const b of bubbles) {
		b.y -= b.v * dt;
		if (b.y < waterY + 4) {
			b.y = H + 4;
			b.x = Math.random() * W;
		}
		g.beginPath();
		g.arc(b.x + Math.sin(clock * 0.9 + b.r) * 3, b.y, b.r, 0, 6.2832);
		g.fill();
	}

	// 「道理」块：水上是纸，水下是实金——沉下去的部分才算真知
	rr(bx, by, bw, bh, 12);
	g.fillStyle = '#fffdf7';
	g.fill();
	g.save();
	g.beginPath();
	g.rect(0, waterY, W, H - waterY);
	g.clip();
	rr(bx, by, bw, bh, 12);
	const gold = g.createLinearGradient(bx, by, bx + bw, by + bh);
	gold.addColorStop(0, '#dda22c');
	gold.addColorStop(0.55, '#c07a20');
	gold.addColorStop(1, '#9e3b2e');
	g.fillStyle = gold;
	g.fill();
	g.restore();
	rr(bx, by, bw, bh, 12);
	g.strokeStyle = zDraw > 0.5 ? 'rgb(224 169 46 / 0.9)' : 'rgb(156 107 18 / 0.45)';
	g.lineWidth = 1.6;
	g.stroke();

	// 块内只留一个大词，说明文案交给舞台下方的 HTML 行，避免与水面线打架
	const label = zDraw < 0.3 ? '道理' : zDraw > 0.7 ? '本能' : '转化中';
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	g.fillStyle = zDraw > 0.55 ? '#fff8e8' : '#23283d';
	g.font = `800 ${Math.round(bh * 0.32)}px ${FONT}`;
	g.fillText(label, bx + bw / 2, by + bh / 2);
	g.textBaseline = 'alphabetic';

	// 水下三层：习惯 / 欲望 / 身体记忆
	g.textAlign = 'right';
	g.font = `600 11px ${FONT}`;
	const strata = ['习惯', '欲望', '身体记忆'];
	for (let i = 0; i < 3; i++) {
		const yy = waterY + (H - waterY) * (0.3 + i * 0.24);
		g.strokeStyle = 'rgb(224 169 46 / 0.1)';
		g.lineWidth = 1;
		g.setLineDash([3, 6]);
		g.beginPath();
		g.moveTo(14, yy);
		g.lineTo(W - 14, yy);
		g.stroke();
		g.setLineDash([]);
		g.fillStyle = 'rgb(224 169 46 / 0.42)';
		g.fillText(strata[i], W - 16, yy - 6);
	}

	// 念头粒子
	if (p.particles) {
		spawnAcc += dt * (0.7 + p.reps * 0.85) * (q.cap / 76);
		while (spawnAcc >= 1 && particles.length < q.cap) {
			spawnAcc -= 1;
			spawn();
		}
		if (spawnAcc > 4) spawnAcc = 4;
	}
	for (let i = particles.length - 1; i >= 0; i--) {
		const s = particles[i];
		if (s.aware) {
			s.vy += 46 * dt;
			s.vx *= 1 - 1.6 * dt;
			s.x += (bx + bw / 2 - s.x) * 0.5 * dt;
		} else {
			s.vx += (p.noise / 100) * 34 * dt * Math.sin(clock * 1.6 + s.seed);
			s.vy *= 1 - 0.5 * dt;
		}
		s.x += s.vx * dt;
		s.y += s.vy * dt;
		const inBlock = s.x > bx && s.x < bx + bw && s.y > by && s.y < by + bh;
		if (s.aware && inBlock) s.life -= dt * 2.6;
		if (!s.aware && s.y > waterY - 6) s.life -= dt * 2.2;
		if (s.y > H + 10 || s.x < -20 || s.x > W + 20) s.life = 0;
		if (s.life <= 0) {
			particles.splice(i, 1);
			continue;
		}
		g.beginPath();
		g.arc(s.x, s.y, s.r * (0.4 + 0.6 * s.life), 0, 6.2832);
		g.fillStyle = s.aware
			? `rgb(224 169 46 / ${0.85 * s.life})`
			: `rgb(123 133 161 / ${0.5 * s.life})`;
		g.fill();
	}

	// 水面：一条会呼吸的金线
	g.beginPath();
	for (let x = 0; x <= W; x += 8) {
		const y = waterY + Math.sin(x * 0.026 + clock * 1.1) * 2.6 + Math.sin(x * 0.011 - clock * 0.7) * 1.6;
		x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
	}
	g.strokeStyle = 'rgb(224 169 46 / 0.9)';
	g.lineWidth = 2;
	g.stroke();
	g.lineTo(W, waterY + 9);
	g.lineTo(0, waterY + 9);
	g.closePath();
	g.fillStyle = 'rgb(224 169 46 / 0.12)';
	g.fill();

	// 两侧标注：窄屏用短词，避免压到中间的块
	const narrow = W < 520;
	g.textAlign = 'left';
	g.font = `700 11.5px ${FONT}`;
	g.fillStyle = 'rgb(156 107 18 / 0.85)';
	g.fillText(narrow ? '显意识' : '显意识 · 水面之上', 14, waterY - 12);
	g.fillStyle = 'rgb(224 169 46 / 0.9)';
	g.fillText(narrow ? '潜意识' : '潜意识 · 水面之下', 14, waterY + 22);
	g.textAlign = 'right';
	g.font = `700 12px ${FONT}`;
	g.fillStyle = 'rgb(35 40 61 / 0.6)';
	g.fillText(`真知 ${Math.round(zDraw * 100)}%`, W - 14, waterY - 12);
	g.textAlign = 'left';
}

// ---------- 导出 ----------
document.getElementById('zx-export').addEventListener('click', () => {
	const m = model(p.days);
	downloadJSON(
		{
			page: 'zhixing',
			note: '示意模型参数与输出，非训练记录',
			exportedAt: new Date().toISOString(),
			params: { ...p },
			outputs: { 真知度: Math.round(m.z), 自动化: Math.round(m.a), 内耗: Math.round(m.n) },
		},
		`zhixing-model-${stamp()}.json`
	);
});

document.getElementById('zx-png').addEventListener('click', () => {
	const m = model(p.days);
	const pad = 28;
	const head = 92;
	const foot = 74;
	const out = document.createElement('canvas');
	const scale = 2;
	out.width = (W + pad * 2) * scale;
	out.height = (H + head + foot + pad) * scale;
	const c = out.getContext('2d');
	c.setTransform(scale, 0, 0, scale, 0, 0);
	c.fillStyle = '#fbf7ee';
	c.fillRect(0, 0, W + pad * 2, H + head + foot + pad);
	c.fillStyle = '#23283d';
	c.font = `900 26px ${FONT}`;
	c.fillText('知行合一 · 事上磨示意模型', pad, pad + 24);
	c.fillStyle = '#9c6b12';
	c.font = `600 13px ${FONT}`;
	c.fillText(
		`每日 ${p.reps} 次 × ${p.minutes} 分 · 觉察 ${p.aware}% · 私欲 ${p.noise}% · 延迟 ${p.delay} 天 · 阻力 ${p.grit} 档 · ${p.days} 天 · 立志${p.seal ? '有' : '无'}`,
		pad,
		pad + 50
	);
	c.drawImage(cv, pad, head, W, H);
	c.fillStyle = '#23283d';
	c.font = `800 17px ${FONT}`;
	c.fillText(
		`真知 ${Math.round(m.z)}%   自动化 ${Math.round(m.a)}%   内耗 ${Math.round(m.n)}%`,
		pad,
		head + H + 32
	);
	c.fillStyle = '#7b85a1';
	c.font = `500 11.5px ${FONT}`;
	c.fillText('心智训练站 · 心法阁 · 示意模型，非心理学测量', pad, head + H + 54);
	out.toBlob((blob) => {
		if (blob) downloadBlob(blob, `zhixing-iceberg-${stamp()}.png`);
	}, 'image/png');
});

// ---------- 五步功夫 / 七日入门 ----------
const stepsRing = document.getElementById('zx-steps-ring');
const stepsDone = document.getElementById('zx-steps-done');
const stepsLabel = document.getElementById('zx-steps-label');
const STEP_WORDS = [
	'功夫还没起头。从第一步「立志」开始。',
	'志已立。下一步：把它砍成两分钟版本，今天做掉。',
	'已经在事上磨了。接着练觉察——念头起处就看见。',
	'省察有了。试试致良知：做一件无人看见的对的事。',
	'四步走完。最后一步是问自己：还需要说服自己吗？',
	'五步齐了。剩下的不是加练，是把 D2 那件小事一直做下去。',
];
bindChecks(document.getElementById('zx-steps'), saved.steps, (state) => {
	const n = state.filter(Boolean).length;
	stepsDone.textContent = String(n);
	stepsLabel.textContent = STEP_WORDS[n];
	paintRing(stepsRing, n, 5);
	xfWrite('zhixing', { steps: state });
	if (n === 5) bell(392, 0.34);
});
{
	const n = (saved.steps || []).filter(Boolean).length;
	stepsDone.textContent = String(n);
	stepsLabel.textContent = STEP_WORDS[n];
	paintRing(stepsRing, n, 5);
}

const weekRing = document.getElementById('zx-week-ring');
const weekDone = document.getElementById('zx-week-done');
const weekLabel = document.getElementById('zx-week-label');
const weekEmpty = document.getElementById('zx-week-empty');
const WEEK_WORDS = [
	'还没起头。第一天只需要写下一件事。',
	'第一天完成。明天把它砍到两分钟，做掉。',
	'两天了。今天练觉察：想逃时说一句「我看见你了」。',
	'三天。重复同一件小事，记下身体的感觉。',
	'四天。今天物理隔离一个干扰源。',
	'五天。让奖励尽快到账——告诉一个人，或写一行结果。',
	'六天。明天回看：这件事还需要说服自己吗？',
	'七天走完。知已经往水面下压了一截。',
];
function paintWeek(state) {
	const n = state.filter(Boolean).length;
	weekDone.textContent = String(n);
	weekLabel.textContent = WEEK_WORDS[n];
	paintRing(weekRing, n, 7);
	weekEmpty.hidden = n !== 7;
}
bindChecks(document.getElementById('zx-week'), saved.week, (state) => {
	paintWeek(state);
	xfWrite('zhixing', { week: state });
	if (state.every(Boolean)) bell(528, 0.4);
});
paintWeek((saved.week || []).map(Boolean));

document.getElementById('zx-week-clear').addEventListener('click', () => {
	for (const b of document.querySelectorAll('#zx-week input[type="checkbox"]')) {
		b.checked = false;
		b.closest('li')?.classList.remove('done');
	}
	paintWeek([]);
	xfWrite('zhixing', { week: [] });
});

// ---------- 启动 ----------
resize();
refresh();
if ('ResizeObserver' in window) {
	new ResizeObserver(() => resize()).observe(cv);
} else {
	window.addEventListener('resize', resize);
}
raf = requestAnimationFrame(frame);
window.addEventListener('pagehide', () => cancelAnimationFrame(raf));