/* Project navigation and device tabs. */
(() => {
  'use strict';
  const find = id => document.getElementById(id);
  const header = document.querySelector('.masthead');
  const menu = find('menu-toggle');
  const navigation = find('chapters');
  const links = Array.from(navigation.querySelectorAll('a'));
  const chapters = links.map(link => find(link.hash.slice(1)));
  const topLink = document.querySelector('.backTop');
  let active = -1;

  function setMenu(open) {
    menu.setAttribute('aria-expanded', String(open));
    navigation.classList.toggle('expanded', open);
  }
  menu.addEventListener('click', event => {
    const open = menu.getAttribute('aria-expanded') !== 'true';
    setMenu(open);
    if (open && !event.detail) links[0].focus();
  });
  header.addEventListener('click', event => {
    if (event.target.closest('a')) setMenu(false);
  });
  document.addEventListener('click', event => {
    if (!header.contains(event.target)) setMenu(false);
  });
  header.addEventListener('focusout', event => {
    if (event.relatedTarget && !header.contains(event.relatedTarget)) setMenu(false);
  });
  function updateLocation() {
    const threshold = header.offsetHeight + 60;
    let current = 0;
    chapters.forEach((section, index) => {
      if (section.getBoundingClientRect().top <= threshold) current = index;
    });
    if (scrollY + innerHeight >= document.documentElement.scrollHeight - 2) current = links.length - 1;
    topLink.classList.toggle('scrolled', scrollY > 360);
    if (current === active) return;
    active = current;
    links.forEach((link, index) => {
      if (index === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  window.addEventListener('scroll', updateLocation, {passive:true});
  window.addEventListener('resize', () => { setMenu(false); updateLocation(); });
  window.addEventListener('load', updateLocation);
  updateLocation();

  header.addEventListener('keydown', event => {
    if (event.key === 'Escape' && navigation.classList.contains('expanded')) {
      setMenu(false);
      menu.focus();
    }
  });

  // Each tab list keeps its own selection, including when its parent is hidden.
  function selectTab(tab) {
    for (const button of tab.parentElement.querySelectorAll('[role=tab]')) {
      const selected = button === tab;
      const panel = find(button.getAttribute('aria-controls'));
      button.tabIndex = selected ? 0 : -1;
      button.setAttribute('aria-selected', String(selected));
      if (!selected && !panel.hidden) panel.querySelector('video')?.pause();
      panel.hidden = !selected;
    }
  }

  const compact = matchMedia('(max-width: 860px)');
  function orientViews() {
    find('hardwareTabs').setAttribute('aria-orientation', compact.matches ? 'horizontal' : 'vertical');
  }
  orientViews();
  compact.addEventListener('change', orientViews);
  for (const group of [find('buildTabs'), find('hardwareTabs')]) {
    const tabs = [...group.querySelectorAll('[role=tab]')];
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => selectTab(tab));
      tab.addEventListener('keydown', event => {
        const last = tabs.length - 1;
        const previous = i === 0 ? last : i - 1;
        const next = i === last ? 0 : i + 1;
        const positions = { ArrowRight: next, ArrowLeft: previous, Home: 0, End: last };
        if (group.getAttribute('aria-orientation') === 'vertical') {
          positions.ArrowUp = previous;
          positions.ArrowDown = next;
        }
        const target = tabs[positions[event.key]];
        if (!target) return;
        event.preventDefault();
        selectTab(target);
        target.focus();
      });
    });
  }

  function followHash() {
    const target = find(location.hash.slice(1));
    if (!target) return;
    // A linked figure can be inside both a device tab and a hardware view.
    const panels = [target.closest('.device-panel'), target.closest('.hardware-view')];
    const concealed = panels.some(panel => panel?.hidden);
    for (const panel of panels) {
      if (panel?.hidden) selectTab(find(panel.getAttribute('aria-labelledby')));
    }
    if (target.id === 'patterns') find('hourlyArchive').open = true;
    if (concealed || target.id === 'patterns') target.scrollIntoView();
  }
  window.addEventListener('hashchange', followHash);
  followHash();

  // Give keyboard visitors one tab stop for the matrix and arrow keys between records.
  const matrix = find('matrix');
  const rows = Array.from(matrix.children, row => [...row.querySelectorAll('button')]);
  const cells = rows.flat();
  if (cells.length) {
    let focusedCell = cells[0];
    cells.slice(1).forEach(cell => cell.tabIndex = -1);
    matrix.addEventListener('focusin', event => {
      if (event.target.tagName !== 'BUTTON') return;
      focusedCell.tabIndex = -1;
      focusedCell = event.target;
      focusedCell.tabIndex = 0;
    });
    matrix.addEventListener('keydown', event => {
      const row = rows.findIndex(r => r.includes(event.target));
      if (row < 0) return;
      const col = rows[row].indexOf(event.target);
      const offset = {ArrowLeft:[0,-1], ArrowRight:[0,1], ArrowUp:[-1,0], ArrowDown:[1,0]}[event.key];
      if (!offset) return;
      event.preventDefault();
      rows[row + offset[0]]?.[col + offset[1]]?.focus();
    });
  }
})();
