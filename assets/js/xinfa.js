// 心法阁共享逻辑（ADR-0017）：阅读页的界面状态、滚动揭示、勾选清单、导出。
// 这里存的是「界面偏好」（勾选、滑块、视图），与 mindgym:v1:sound 同类，
// 不是训练数据——训练记录的唯一真源仍是 store.js 的会话日志（ADR-0012）。

import { blip, chime } from './audio.js';

const XF_KEY = 'mindgym:v1:xinfa';

function readAll() {
	try {
		const raw = localStorage.getItem(XF_KEY);
		const obj = raw ? JSON.parse(raw) : {};
		return obj && typeof obj === 'object' ? obj : {};
	} catch (err) {
		// 隐私模式或数据损坏：退回空状态，页面照常可用，只是不记住勾选
		return {};
	}
}

// 取某页的界面状态；defaults 兜底，缺字段不会让页面拿到 undefined
export function xfRead(page, defaults) {
	const saved = readAll()[page];
	return { ...defaults, ...(saved && typeof saved === 'object' ? saved : {}) };
}

export function xfWrite(page, patch) {
	const all = readAll();
	all[page] = { ...(all[page] || {}), ...patch };
	try {
		localStorage.setItem(XF_KEY, JSON.stringify(all));
	} catch (err) {
		// 存不上就只在本次会话内生效
	}
}

// 滑块：把当前值写成 --fill 百分比，轨道自己涂色（WebKit 没有 ::-moz-range-progress）
export function paintRange(input) {
	const min = Number(input.min || 0);
	const max = Number(input.max || 100);
	const pct = max === min ? 0 : ((Number(input.value) - min) / (max - min)) * 100;
	input.style.setProperty('--fill', `${pct}%`);
}

export function bindRange(input, onInput) {
	paintRange(input);
	input.addEventListener('input', () => {
		paintRange(input);
		onInput(Number(input.value));
	});
}

// 滚动揭示：只给首屏以下的元素加 .pre 再观察。
// 脚本没跑起来时全文保持可见——内容页不许因为 JS 失效而空白（ADR-0014 分层）。
export function initReveal(root = document) {
	const els = [...root.querySelectorAll('.xf-reveal')];
	if (!('IntersectionObserver' in window)) return;
	const io = new IntersectionObserver(
		(entries) => {
			for (const e of entries) {
				if (!e.isIntersecting) continue;
				e.target.classList.remove('pre');
				io.unobserve(e.target);
			}
		},
		{ rootMargin: '0px 0px -6% 0px', threshold: 0.06 }
	);
	for (const el of els) {
		if (el.getBoundingClientRect().top < window.innerHeight * 0.94) continue;
		el.classList.add('pre');
		io.observe(el);
	}

	// 锚点目标立即落定：.pre 的位移会让浏览器按「移位后」的位置滚，
	// 揭示动画走完元素又上移 20px，标题就钻到顶栏底下了。跳转前先把位移归零。
	const settle = (el) => {
		if (!el || !el.classList.contains('pre')) return;
		el.classList.remove('pre');
		el.style.transition = 'none';
		requestAnimationFrame(() => {
			el.style.transition = '';
		});
	};
	const byHash = (hash) => {
		if (hash.length > 1) settle(document.getElementById(hash.slice(1)));
	};
	document.addEventListener(
		'click',
		(e) => {
			const a = e.target.closest?.('a[href^="#"]');
			if (a) byHash(a.getAttribute('href'));
		},
		true
	);
	window.addEventListener('hashchange', () => byHash(window.location.hash));
	byHash(window.location.hash);
}

// 勾选清单：状态数组驱动，勾满放一声琶音。onChange 拿到最新数组。
export function bindChecks(root, initial, onChange) {
	const boxes = [...root.querySelectorAll('input[type="checkbox"]')];
	const state = boxes.map((b, i) => Boolean(initial?.[i]));
	const paint = () => {
		boxes.forEach((b, i) => {
			b.checked = state[i];
			b.closest('li')?.classList.toggle('done', state[i]);
		});
	};
	paint();
	boxes.forEach((b, i) => {
		b.addEventListener('change', () => {
			state[i] = b.checked;
			b.closest('li')?.classList.toggle('done', state[i]);
			if (state[i]) blip(720, 0.1);
			onChange(state.slice());
			if (state.every(Boolean)) chime();
		});
	});
	return state;
}

// 进度环：SVG circle 的 dashoffset 随完成比例走
export function paintRing(circle, done, total) {
	const r = Number(circle.getAttribute('r'));
	const c = 2 * Math.PI * r;
	circle.style.strokeDasharray = `${c}`;
	circle.style.strokeDashoffset = `${c * (1 - (total ? done / total : 0))}`;
}

// 侧栏滚动定位：哪一节在视口里，哪一条导航点亮
export function initScrollSpy(links, sections) {
	if (!('IntersectionObserver' in window) || sections.length === 0) return;
	const byId = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
	let current = null;
	const setCurrent = (id) => {
		if (id === current) return;
		current = id;
		for (const a of links) a.removeAttribute('aria-current');
		byId.get(id)?.setAttribute('aria-current', 'true');
	};
	const io = new IntersectionObserver(
		(entries) => {
			// 取当前相交且最靠上的一节，避免来回跳
			const visible = entries
				.filter((e) => e.isIntersecting)
				.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
			if (visible[0]) setCurrent(visible[0].target.id);
		},
		{ rootMargin: '-72px 0px -62% 0px', threshold: 0 }
	);
	for (const s of sections) io.observe(s);
	setCurrent(sections[0].id);
}

export function downloadBlob(blob, filename) {
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	a.click();
	URL.revokeObjectURL(url);
}

export function downloadJSON(data, filename) {
	downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), filename);
}

export function stamp() {
	const d = new Date();
	return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('');
}