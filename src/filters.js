// Genre tree panel: sectors → subgenres → sub-subgenres, built lazily (6k rows would be heavy).
export function createFilters({ panel, tree, crumbs, network, onPick, onClear }) {
  const { genres, families, count } = network;
  const children = Array.from({ length: count }, () => []);
  genres.forEach((g, i) => g.parent >= 0 && children[g.parent].push(i));
  const size = new Int32Array(count);
  const sizeOf = (i) => (size[i] ||= 1 + children[i].reduce((s, c) => s + sizeOf(c), 0));
  for (const c of children) c.sort((a, b) => sizeOf(b) - sizeOf(a) || genres[b].pop - genres[a].pop);

  const rows = new Map(); // genre index -> <li>
  let active = null;

  function row(i, label, color) {
    const li = document.createElement('li');
    const line = document.createElement('div');
    line.className = 'row';
    const exp = document.createElement('button');
    exp.type = 'button';
    exp.className = 'exp';
    exp.setAttribute('aria-label', `Mostrar subgéneros de ${label}`);
    exp.textContent = children[i].length ? '▸' : '';
    exp.disabled = !children[i].length;
    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'name';
    name.innerHTML = `<span class="dot"></span><span class="txt"></span><small></small>`;
    name.querySelector('.dot').style.background = color;
    name.querySelector('.txt').textContent = label;
    name.querySelector('small').textContent = children[i].length ? sizeOf(i) - 1 : '';
    line.append(exp, name);
    li.append(line);
    exp.addEventListener('click', () => toggle(i));
    name.addEventListener('click', () => onPick(i));
    rows.set(i, li);
    return li;
  }

  function toggle(i, open) {
    const li = rows.get(i);
    let ul = li.querySelector(':scope > ul');
    if (!ul) {
      ul = document.createElement('ul');
      ul.hidden = true;
      ul.append(...children[i].map((c) => row(c, genres[c].name, `#${network.colors[c].getHexString()}`)));
      li.append(ul);
    }
    ul.hidden = open === undefined ? !ul.hidden : !open;
    li.querySelector(':scope > .row > .exp').textContent = ul.hidden ? '▸' : '▾';
  }

  tree.append(...families.map((f) => row(f.hub, f.name, f.color)));

  const path = (i) => {
    const p = [];
    for (let j = i; j >= 0; j = genres[j].parent) p.unshift(j);
    return p;
  };

  function show(i) {
    const p = path(i);
    p.slice(0, -1).forEach((j) => toggle(j, true));
    active?.classList.remove('active');
    active = rows.get(i)?.querySelector(':scope > .row') ?? null;
    active?.classList.add('active');
    active?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

    crumbs.replaceChildren();
    p.forEach((j, k) => {
      if (k) crumbs.append(Object.assign(document.createElement('span'), { className: 'sep', textContent: '›' }));
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: k === 0 ? families[genres[j].family].name : genres[j].name });
      b.addEventListener('click', () => onPick(j));
      crumbs.append(b);
    });
    const clear = Object.assign(document.createElement('button'), { type: 'button', className: 'clear', textContent: '✕', title: 'Quitar filtro' });
    clear.setAttribute('aria-label', 'Quitar filtro');
    clear.addEventListener('click', onClear);
    crumbs.append(clear);
    crumbs.hidden = false;
  }

  function clear() {
    active?.classList.remove('active');
    active = null;
    crumbs.hidden = true;
  }

  panel.querySelector('#filters-toggle').addEventListener('click', () => panel.classList.toggle('open'));
  panel.querySelector('#filters-all').addEventListener('click', onClear);

  return { show, clear, path };
}
