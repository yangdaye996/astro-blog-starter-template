// 内心境界页（ADR-0017）：十重自评图谱 + 阶梯侧栏 + 场景对照 + 二十一日练习。
// 自评与勾选属界面偏好，存 xinfa.js（非训练数据，ADR-0012 的会话日志不受影响）。

import { initSoundToggle } from '../ui.js';
import { bell, blip } from '../audio.js';
import {
	xfRead,
	xfWrite,
	bindRange,
	paintRange,
	bindChecks,
	paintRing,
	initReveal,
	initScrollSpy,
	downloadJSON,
	downloadBlob,
	stamp,
} from '../xinfa.js';

initSoundToggle();

const REALMS = [
	{ name: '不解释', gym: '斯特鲁普' },
	{ name: '不期待', gym: '冥想' },
	{ name: '接受一切', gym: 'N-back' },
	{ name: '延迟满足', gym: '序列记忆' },
	{ name: '孤独力', gym: '冥想' },
	{ name: '专注力', gym: '舒尔特' },
	{ name: '钝感力', gym: '斯特鲁普' },
	{ name: '极致自律', gym: '心算' },
	{ name: '空杯心态', gym: 'N-back' },
	{ name: '死磕精神', gym: '序列记忆' },
];
const N = REALMS.length;
const CASE_LABELS = ['被当众否定', '结果还没出', '被误解', '一个人待着', '努力没回报', '被超越'];

const DEFAULTS = { scores: Array(N).fill(0), drills: Array(N).fill(false), plan: Array(21).fill(false), view: 'radar', sort: 'order' };
const saved = xfRead('jingjie', DEFAULTS);
const scores = Array.from({ length: N }, (_, i) => {
	const v = Number(saved.scores?.[i]);
	return Number.isFinite(v) ? Math.min(5, Math.max(0, Math.round(v))) : 0;
});
const state = {
	view: saved.view === 'bars' ? 'bars' : 'radar',
	sort: ['order', 'weak', 'strong'].includes(saved.sort) ? saved.sort : 'order',
};

let saveTimer = 0;
function save() {
	clearTimeout(saveTimer);
	saveTimer = setTimeout(
		() => xfWrite('jingjie', { scores: scores.slice(), view: state.view, sort: state.sort }),
		260
	);
}

// ---------- 面板滑块 ----------
const sliderBox = document.getElementById('jj-sliders');
sliderBox.innerHTML = REALMS.map(
	(r, i) => `
	<div class="xf-ctl-row">
		<span class="lab" id="jj-lab-${i + 1}">${String(i + 1).padStart(2, '0')} ${r.name}</span>
		<span class="val num" id="jj-val-${i + 1}">${scores[i]}</span>
		<input class="xf-range" type="range" min="0" max="5" step="1" value="${scores[i]}" data-panel="${i + 1}" aria-labelledby="jj-lab-${i + 1}" />
	</div>`
).join('');

// ---------- 阶梯侧栏 ----------
const railBox = document.getElementById('jj-steps-nav');
railBox.innerHTML = REALMS.map(
	(r, i) => `
	<a class="jj-step" href="#jj-${i + 1}" data-rail="${i + 1}">
		<span class="n num">${i + 1}</span>
		<span class="t">${r.name}</span>
		<span class="s num" data-rails="${i + 1}">${scores[i]}</span>
		<span class="bar"><i data-railbar="${i + 1}" style="width: ${scores[i] * 20}%"></i></span>
	</a>`
).join('');

const radar = document.getElementById('jj-radar');
const bars = document.getElementById('jj-bars');
const totalEl = document.getElementById('jj-total');
const avgEl = document.getElementById('jj-avg');
const railSum = document.getElementById('jj-rail-sum');
const verdict = document.getElementById('jj-verdict');
const emptyMsg = document.getElementById('jj-empty');

// 条形视图的亮度梯度：高分亮金、低分玄墨，靠明度与直接标数区分，不只靠色相
function barColor(v) {
	const t = v / 5;
	const mix = (a, b) => Math.round(a + (b - a) * t);
	const lo = [58, 65, 96];
	const hi = [224, 169, 46];
	return `rgb(${mix(lo[0], hi[0])} ${mix(lo[1], hi[1])} ${mix(lo[2], hi[2])})`;
}

function drawRadar() {
	const cx = 200;
	const cy = 180;
	const R = 112;
	const LR = 146;
	const ang = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / N;
	const pt = (i, r) => [cx + Math.cos(ang(i)) * r, cy + Math.sin(ang(i)) * r];
	const poly = (r) => Array.from({ length: N }, (_, i) => pt(i, r).map((v) => v.toFixed(1)).join(',')).join(' ');
	let grid = '';
	for (let k = 1; k <= 5; k++) {
		grid += `<polygon points="${poly((R * k) / 5)}" fill="none" stroke="rgb(255 255 255 / ${k === 5 ? 0.22 : 0.09})" stroke-width="1" />`;
	}
	let axes = '';
	let labels = '';
	let dots = '';
	for (let i = 0; i < N; i++) {
		const [x, y] = pt(i, R);
		axes += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgb(255 255 255 / 0.12)" stroke-width="1" />`;
		const [lx, ly] = pt(i, LR);
		const c = Math.cos(ang(i));
		const anchor = Math.abs(c) < 0.25 ? 'middle' : c > 0 ? 'start' : 'end';
		labels += `<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="${anchor}" font-size="12.5" font-weight="700" fill="#c3c8dc">${REALMS[i].name}</text>`;
		labels += `<text x="${lx.toFixed(1)}" y="${(ly + 19).toFixed(1)}" text-anchor="${anchor}" font-size="12" font-weight="700" fill="#e0a92e" font-family="Bahnschrift, DIN Alternate, sans-serif">${scores[i]}</text>`;
		const [dx, dy] = pt(i, (R * scores[i]) / 5);
		dots += `<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="${(2.6 + scores[i] * 0.5).toFixed(1)}" fill="#e0a92e" />`;
	}
	radar.innerHTML = `${grid}${axes}<polygon points="${Array.from({ length: N }, (_, i) => pt(i, (R * scores[i]) / 5).map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="rgb(224 169 46 / 0.2)" stroke="#e0a92e" stroke-width="2.4" stroke-linejoin="round" />${dots}${labels}`;
}

function drawBars() {
	bars.innerHTML = REALMS.map(
		(r, i) => `
		<li>
			<span>${r.name}</span>
			<span class="track"><i class="fill" style="width: ${scores[i] * 20}%; background: ${barColor(scores[i])}"></i></span>
			<span class="v num">${scores[i]}</span>
		</li>`
	).join('');
}

const BANDS = [
	'十重都还没起头。别急着全练——挑最弱的一重，先磨二十一天。',
	'有几重已经冒头，但大部分还停在「知道」层。回到知行合一页，用事上磨把它们压下去。',
	'半数心境已经长在身上。剩下的短板很清楚，集中磨那一两重，比全面铺开有效。',
	'多数维度已经稳定。注意别把「能忍」误当成「境界」——看的是反应，不是克制。',
	'十重都接近本能。这时候的功课不是再加，是别退回去：境随心转，也要时时勤拂拭。',
];

function paint() {
	const total = scores.reduce((a, b) => a + b, 0);
	const avg = total / N;
	totalEl.textContent = String(total);
	avgEl.textContent = avg.toFixed(1);
	railSum.textContent = String(total);
	emptyMsg.hidden = total !== 0;

	let weak = 0;
	let strong = 0;
	for (let i = 1; i < N; i++) {
		if (scores[i] < scores[weak]) weak = i;
		if (scores[i] > scores[strong]) strong = i;
	}
	verdict.innerHTML =
		total === 0
			? '打完分这里会给一句判词，指出最该先磨的那一重。'
			: `均分 <b>${avg.toFixed(1)}</b>。最该先磨：<b>${REALMS[weak].name}</b>（${scores[weak]}/5，去${REALMS[weak].gym}磨）；已经长出来：<b>${REALMS[strong].name}</b>（${scores[strong]}/5）。${BANDS[Math.min(4, Math.floor(avg))]}`;

	for (let i = 0; i < N; i++) {
		const v = scores[i];
		document.getElementById(`jj-val-${i + 1}`).textContent = String(v);
		document.querySelector(`[data-rails="${i + 1}"]`).textContent = String(v);
		document.querySelector(`[data-railbar="${i + 1}"]`).style.width = `${v * 20}%`;
		document.querySelector(`[data-score="${i + 1}"]`).textContent = `${v} / 5`;
		document.querySelector(`[data-selfval="${i + 1}"]`).textContent = String(v);
		const panel = document.querySelector(`[data-panel="${i + 1}"]`);
		const inline = document.querySelector(`[data-self="${i + 1}"]`);
		if (Number(panel.value) !== v) {
			panel.value = String(v);
			paintRange(panel);
		}
		if (Number(inline.value) !== v) {
			inline.value = String(v);
			paintRange(inline);
		}
	}
	drawRadar();
	drawBars();
	applySort();
}

function setScore(i, v) {
	scores[i] = v;
	paint();
	save();
}

for (const el of sliderBox.querySelectorAll('[data-panel]')) {
	bindRange(el, (v) => setScore(Number(el.dataset.panel) - 1, v));
}
for (const el of document.querySelectorAll('[data-self]')) {
	bindRange(el, (v) => setScore(Number(el.dataset.self) - 1, v));
}

// ---------- 视图与排序 ----------
const viewSeg = document.getElementById('jj-view');
function applyView() {
	for (const b of viewSeg.querySelectorAll('button')) {
		b.setAttribute('aria-pressed', String(b.dataset.value === state.view));
	}
	radar.hidden = state.view !== 'radar';
	bars.hidden = state.view !== 'bars';
}
for (const b of viewSeg.querySelectorAll('button')) {
	b.addEventListener('click', () => {
		state.view = b.dataset.value;
		applyView();
		save();
	});
}

const stack = document.getElementById('jj-realm-stack');
const sortSel = document.getElementById('jj-sort');
sortSel.value = state.sort;
let lastOrder = '';
function applySort() {
	const idx = Array.from({ length: N }, (_, i) => i);
	if (state.sort === 'weak') idx.sort((a, b) => scores[a] - scores[b] || a - b);
	if (state.sort === 'strong') idx.sort((a, b) => scores[b] - scores[a] || a - b);
	const sig = `${state.sort}:${idx.join(',')}`;
	if (sig === lastOrder) return;
	lastOrder = sig;
	for (const i of idx) {
		stack.append(document.getElementById(`jj-${i + 1}`));
		railBox.append(railBox.querySelector(`[data-rail="${i + 1}"]`));
	}
}
sortSel.addEventListener('change', () => {
	state.sort = sortSel.value;
	applySort();
	save();
});

document.getElementById('jj-sample').addEventListener('click', () => {
	const demo = [4, 3, 2, 3, 4, 2, 3, 2, 4, 3];
	for (let i = 0; i < N; i++) scores[i] = demo[i];
	paint();
	save();
	blip(660, 0.12);
});
document.getElementById('jj-reset').addEventListener('click', () => {
	scores.fill(0);
	paint();
	save();
});

document.getElementById('jj-export').addEventListener('click', () => {
	const total = scores.reduce((a, b) => a + b, 0);
	downloadJSON(
		{
			page: 'jingjie',
			note: '十重自评，界面偏好，非训练记录',
			exportedAt: new Date().toISOString(),
			total,
			average: Number((total / N).toFixed(2)),
			realms: REALMS.map((r, i) => ({ 序: i + 1, 境界: r.name, 自评: scores[i], 对应训练: r.gym })),
		},
		`jingjie-profile-${stamp()}.json`
	);
});
document.getElementById('jj-svg').addEventListener('click', () => {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 360" width="800" height="720"><rect width="400" height="360" fill="#23283d" />${radar.innerHTML}</svg>`;
	downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `jingjie-radar-${stamp()}.svg`);
});

// ---------- 每一重的「今天练了」 ----------
const drills = Array.from({ length: N }, (_, i) => Boolean(saved.drills?.[i]));
for (const box of document.querySelectorAll('[data-drill]')) {
	const i = Number(box.dataset.drill) - 1;
	box.checked = drills[i];
	box.addEventListener('change', () => {
		drills[i] = box.checked;
		if (box.checked) blip(720, 0.1);
		xfWrite('jingjie', { drills: drills.slice() });
		if (drills.every(Boolean)) bell(440, 0.34);
	});
}

// ---------- 场景对照 ----------
const caseStack = document.getElementById('jj-case-stack');
const caseArticles = [...caseStack.querySelectorAll('.jj-case')];
const caseBox = document.getElementById('jj-cases');
caseBox.innerHTML = CASE_LABELS.map(
	(t, i) => `<button type="button" data-case="${i}" aria-pressed="${i === 0}">${t}</button>`
).join('');
function showCase(i) {
	caseArticles.forEach((a, k) => {
		a.hidden = k !== i;
	});
	for (const b of caseBox.querySelectorAll('button')) {
		b.setAttribute('aria-pressed', String(Number(b.dataset.case) === i));
	}
}
for (const b of caseBox.querySelectorAll('button')) {
	b.addEventListener('click', () => showCase(Number(b.dataset.case)));
}
showCase(0);

// ---------- 二十一日 ----------
const planRing = document.getElementById('jj-plan-ring');
const planDone = document.getElementById('jj-plan-done');
const planLabel = document.getElementById('jj-plan-label');
const planEmpty = document.getElementById('jj-plan-empty');
const planLists = ['jj-plan-a', 'jj-plan-b', 'jj-plan-c'].map((id) => document.getElementById(id));
const plan = Array.from({ length: 21 }, (_, i) => Boolean(saved.plan?.[i]));
function paintPlan() {
	const n = plan.filter(Boolean).length;
	planDone.textContent = String(n);
	paintRing(planRing, n, 21);
	planEmpty.hidden = n !== 21;
	planLabel.textContent =
		n === 0
			? '还没开始。第一周只收注意力，不加任务。'
			: n < 7
				? `第一周进行中（${n}/7）。先把注意力收回来，别急着加任务。`
				: n < 14
					? `第二周进行中（${n - 7}/7）。把秩序立起来，不靠心情。`
					: n < 21
						? `第三周进行中（${n - 14}/7）。把十重用进真实的事。`
						: '二十一天走完。回到自评，看看哪一重真的动了。';
}
planLists.forEach((list, w) => {
	bindChecks(list, plan.slice(w * 7, w * 7 + 7), (slice) => {
		for (let i = 0; i < 7; i++) plan[w * 7 + i] = slice[i];
		paintPlan();
		xfWrite('jingjie', { plan: plan.slice() });
		if (plan.every(Boolean)) bell(528, 0.4);
	});
});
paintPlan();
document.getElementById('jj-plan-clear').addEventListener('click', () => {
	plan.fill(false);
	for (const list of planLists) {
		for (const b of list.querySelectorAll('input[type="checkbox"]')) {
			b.checked = false;
			b.closest('li')?.classList.remove('done');
		}
	}
	paintPlan();
	xfWrite('jingjie', { plan: plan.slice() });
});

// ---------- 山峦视差 ----------
const layers = [...document.querySelectorAll('.jj-mountains .layer')];
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!reduce && layers.length) {
	let ticking = false;
	const onScroll = () => {
		if (ticking) return;
		ticking = true;
		requestAnimationFrame(() => {
			const y = window.scrollY;
			for (const l of layers) {
				l.style.transform = `translateY(${(y * Number(l.dataset.depth)).toFixed(1)}px)`;
			}
			ticking = false;
		});
	};
	window.addEventListener('scroll', onScroll, { passive: true });
	onScroll();
}

// ---------- 启动 ----------
applyView();
paint();
initScrollSpy([...railBox.querySelectorAll('.jj-step')], [...stack.querySelectorAll('.jj-realm')]);
initReveal();