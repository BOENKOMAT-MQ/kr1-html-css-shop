/* ==========================================================
   ShopProject — общий скрипт
   Содержание:
   1. Хранилище и утилиты
   2. Тема (светлая / тёмная) с эффектом «наплыва»
   3. Меню-бургер
   4. Авторизация и избранное
   5. Карточки товаров, живой поиск, «недавно смотрели», отзывы
   6. Каталог: фильтры и сортировка
   7. Страница товара
   8. Личный кабинет
   9. Заявка и модальное окно
   10. Эффект: бегущие цифры
   11. Виджет чата поддержки
   ========================================================== */
(() => {
  'use strict';

  /* ---------- 1. Хранилище и утилиты ---------- */

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (error) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (error) { /* хранилище недоступно — работаем без него */ }
    },
    remove(key) {
      try {
        localStorage.removeItem(key);
      } catch (error) { /* ничего */ }
    }
  };

  const PRODUCTS = window.PRODUCTS || [];
  const findProduct = (id) => PRODUCTS.find((product) => product.id === id);
  /* formatPrice, pictureHtml и др. приходят из js/data.js (подключён перед main.js) */
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';

  /* Всплывающее уведомление */
  let toastEl;
  let toastTimer;
  function showToast(text, linkHref, linkText) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = '';
    const span = document.createElement('span');
    span.textContent = text;
    toastEl.appendChild(span);
    if (linkHref) {
      const link = document.createElement('a');
      link.href = linkHref;
      link.textContent = linkText;
      toastEl.appendChild(link);
    }
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 3500);
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  /* ---------- 2. Тема с эффектом «наплыва» ---------- */

  const root = document.documentElement;
  const themeButton = $('#theme-toggle');

  function currentTheme() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('shop_theme', theme);
    } catch (error) { /* ничего */ }
    if (themeButton) {
      themeButton.setAttribute('aria-label', theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
    }
  }

  function toggleTheme(event) {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    const rect = themeButton.getBoundingClientRect();
    const x = event && event.clientX ? event.clientX : rect.left + rect.width / 2;
    const y = event && event.clientY ? event.clientY : rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const keyframes = {
      clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`]
    };

    if (reduceMotion) {
      applyTheme(next);
      return;
    }

    // Основной способ: View Transitions API — старая картинка остаётся,
    // новая «наплывает» кругом от кнопки.
    if (typeof document.startViewTransition === 'function') {
      const transition = document.startViewTransition(() => applyTheme(next));
      transition.ready.then(() => {
        root.animate(keyframes, {
          duration: 750,
          easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
          pseudoElement: '::view-transition-new(root)'
        });
      }).catch(() => { /* переход пропущен */ });
      return;
    }

    // Запасной способ: цветной круг расширяется, потом тема меняется
    const wave = document.createElement('div');
    wave.className = 'theme-wave';
    wave.style.background = next === 'dark' ? '#000000' : '#ffffff';
    document.body.appendChild(wave);
    const animation = wave.animate(keyframes, { duration: 650, easing: 'ease-in-out', fill: 'forwards' });
    animation.onfinish = () => {
      applyTheme(next);
      const fade = wave.animate({ opacity: [1, 0] }, { duration: 250, fill: 'forwards' });
      fade.onfinish = () => wave.remove();
    };
  }

  if (themeButton) {
    applyTheme(currentTheme());
    themeButton.addEventListener('click', toggleTheme);
  }

  /* ---------- 3. Меню-бургер ---------- */

  const burger = $('#burger');
  const nav = $('#site-nav');
  if (burger && nav) {
    const setMenu = (open) => {
      nav.classList.toggle('is-open', open);
      burger.setAttribute('aria-expanded', String(open));
    };
    burger.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
    /* закрываем меню: по ссылке, по Esc, по нажатию вне меню, при переходе на широкий экран */
    nav.addEventListener('click', (event) => { if (event.target.closest('a')) { setMenu(false); } });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) { setMenu(false); burger.focus(); }
    });
    document.addEventListener('click', (event) => {
      if (nav.classList.contains('is-open') && !nav.contains(event.target) && !burger.contains(event.target)) { setMenu(false); }
    });
    window.matchMedia('(min-width: 801px)').addEventListener('change', (event) => { if (event.matches) { setMenu(false); } });
  }

  /* ---------- 4. Авторизация и избранное ---------- */

  const Auth = {
    users: () => store.get('shop_users', []),
    save: (users) => store.set('shop_users', users),
    id: () => store.get('shop_session', null),
    current() {
      const id = this.id();
      return this.users().find((user) => user.id === id) || null;
    },
    register({ name, email, password }) {
      const users = this.users();
      const mail = email.trim().toLowerCase();
      if (users.some((user) => user.email === mail)) {
        return { ok: false, error: 'Пользователь с таким e-mail уже зарегистрирован.' };
      }
      const user = { id: 'u' + Date.now(), name: name.trim(), email: mail, password, phone: '', city: '' };
      users.push(user);
      this.save(users);
      this.startSession(user.id);
      return { ok: true, user };
    },
    login({ email, password }) {
      const mail = email.trim().toLowerCase();
      const user = this.users().find((item) => item.email === mail && item.password === password);
      if (!user) {
        return { ok: false, error: 'Неверный e-mail или пароль.' };
      }
      this.startSession(user.id);
      return { ok: true, user };
    },
    startSession(id) {
      Favs.mergeGuestInto(id);
      store.set('shop_session', id);
    },
    logout() {
      store.remove('shop_session');
    },
    update(patch) {
      const users = this.users();
      const index = users.findIndex((user) => user.id === this.id());
      if (index === -1) return;
      users[index] = { ...users[index], ...patch };
      this.save(users);
    }
  };

  const Favs = {
    key: (id) => 'shop_favs_' + (id || Auth.id() || 'guest'),
    list() {
      return store.get(this.key(), []);
    },
    has(productId) {
      return this.list().includes(productId);
    },
    toggle(productId) {
      const list = this.list();
      const index = list.indexOf(productId);
      if (index === -1) {
        list.push(productId);
      } else {
        list.splice(index, 1);
      }
      store.set(this.key(), list);
      return index === -1;
    },
    mergeGuestInto(userId) {
      const guest = store.get('shop_favs_guest', []);
      if (!guest.length) return;
      const own = store.get(this.key(userId), []);
      store.set(this.key(userId), Array.from(new Set([...own, ...guest])));
      store.remove('shop_favs_guest');
    }
  };

  function refreshFavUi() {
    const list = Favs.list();
    $$('.fav-btn[data-fav]').forEach((button) => {
      const active = list.includes(button.dataset.fav);
      button.setAttribute('aria-pressed', String(active));
      const label = active ? 'Убрать из избранного' : 'Добавить в избранное';
      button.setAttribute('aria-label', label);
      const text = button.querySelector('.fav-btn__text');
      if (text) text.textContent = active ? 'В избранном' : 'В избранное';
    });
    const badge = $('#fav-badge');
    if (badge) {
      badge.textContent = String(list.length);
      badge.hidden = list.length === 0;
    }
    const count = $('#cabinet-fav-count');
    if (count) {
      count.textContent = String(list.length);
      count.hidden = list.length === 0;
    }
  }

  document.addEventListener('click', (event) => {
    const button = event.target.closest('.fav-btn[data-fav]');
    if (!button) return;
    event.preventDefault();
    const added = Favs.toggle(button.dataset.fav);
    refreshFavUi();
    document.dispatchEvent(new CustomEvent('favs:changed'));
    if (added) {
      showToast('Добавлено в избранное.', 'account.html#favorites', 'Открыть');
    } else {
      showToast('Удалено из избранного.');
    }
  });

  /* ---------- 5. Карточки товаров (для кабинета и «похожих») ---------- */

  function cardHtml(product, options = {}) {
    const badgeClass = product.badge && product.badge[1] ? ` product-card__badge--${product.badge[1]}` : '';
    const badge = product.badge && product.badge[0]
      ? `<span class="product-card__badge${badgeClass}">${product.badge[0]}</span>` : '';
    const discountClass = product.old ? ' product-card--discount' : '';
    const oldPrice = product.old ? `<span class="product-card__old-price">${formatPrice(product.old)}</span>` : '';
    const link = `product.html?id=${product.id}`;
    return `
      <article class="product-card${discountClass}" data-id="${product.id}">
        <a class="product-card__media product-card__media--${product.media}" href="${link}" tabindex="-1" aria-hidden="true">
          ${badge}
          ${pictureHtml(product.img, product.name, { className: 'product-card__image', sizes: '(max-width: 600px) 92vw, (max-width: 1000px) 46vw, 380px' })}
        </a>
        <button class="fav-btn" type="button" data-fav="${product.id}" aria-pressed="false" aria-label="Добавить в избранное">${HEART_SVG}</button>
        <div class="product-card__body">
          <p class="product-card__category">${product.catName}</p>
          <h3 class="product-card__title"><a href="${link}">${escapeHtml(product.name)}</a></h3>
          <p class="product-card__description">${escapeHtml(product.short)}</p>
          <p class="product-card__price">${formatPrice(product.price)}${oldPrice}</p>
          <div class="product-card__actions">
            <a class="button button--primary button--small" href="${link}">Подробнее</a>
            ${options.removable ? '' : `<a class="button button--secondary button--small" href="order.html?product=${product.id}">Заказать</a>`}
          </div>
        </div>
      </article>`;
  }

  /* ---------- 5а. Живой поиск в шапке ---------- */

  const searchToggle = $('#search-toggle');
  const searchBox = $('#search-box');
  const searchInput = $('#search-input');
  const searchResults = $('#search-results');

  if (searchToggle && searchBox && searchInput && searchResults) {
    const MAX_RESULTS = 5;

    /* Русские запросы превращаем в названия товаров: «айфон» → iphone */
    const ALIASES = {
      'айфон': 'iphone', 'макбук': 'macbook', 'айпад': 'ipad', 'имак': 'imac',
      'вотч': 'watch', 'часы': 'watch', 'эйрподс': 'airpods', 'аирподс': 'airpods',
      'наушники': 'airpods', 'ноутбук': 'macbook'
    };
    const normalizeWord = (word) => {
      if (word.length < 3) return word;
      const key = Object.keys(ALIASES).find((alias) => alias.startsWith(word));
      return key ? ALIASES[key] : word;
    };

    const findMatches = (query) => {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean).map(normalizeWord);
      if (!words.length) return [];
      return PRODUCTS.filter((product) => {
        const haystack = `${product.name} ${product.catName} ${product.short}`.toLowerCase();
        return words.every((word) => haystack.includes(word));
      });
    };

    const renderSearch = () => {
      const query = searchInput.value.trim();
      if (!query) {
        searchResults.hidden = true;
        searchResults.innerHTML = '';
        return;
      }
      const matches = findMatches(query);
      searchResults.hidden = false;
      if (!matches.length) {
        searchResults.innerHTML = '<li class="header-search__empty">Ничего не найдено. Попробуйте «iPhone» или «Mac».</li>';
        return;
      }
      searchResults.innerHTML = matches.slice(0, MAX_RESULTS).map((product) => `
        <li><a class="header-search__item" href="product.html?id=${product.id}">
          <span class="header-search__thumb">${pictureHtml(product.img, '', { className: 'header-search__img', sizes: '48px' })}</span>
          <span class="header-search__text">
            <span class="header-search__name">${escapeHtml(product.name)}</span>
            <span class="header-search__meta">${escapeHtml(product.catName)} · ${formatPrice(product.price)}</span>
          </span>
        </a></li>`).join('') +
        (matches.length > MAX_RESULTS
          ? `<li class="header-search__empty">Показаны первые ${MAX_RESULTS} из ${matches.length}</li>` : '');
    };

    const openSearch = () => {
      searchBox.hidden = false;
      searchToggle.setAttribute('aria-expanded', 'true');
      searchInput.focus();
      renderSearch();
    };
    const closeSearch = () => {
      searchBox.hidden = true;
      searchToggle.setAttribute('aria-expanded', 'false');
    };

    searchToggle.addEventListener('click', () => (searchBox.hidden ? openSearch() : closeSearch()));
    searchInput.addEventListener('input', renderSearch);

    searchInput.addEventListener('keydown', (event) => {
      const links = $$('.header-search__item', searchResults);
      if (event.key === 'ArrowDown' && links.length) {
        event.preventDefault();
        links[0].focus();
      } else if (event.key === 'Enter' && links.length) {
        event.preventDefault();
        location.href = links[0].href;
      }
    });

    searchResults.addEventListener('keydown', (event) => {
      const links = $$('.header-search__item', searchResults);
      const index = links.indexOf(document.activeElement);
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        (links[index + 1] || links[0]).focus();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (index <= 0) searchInput.focus(); else links[index - 1].focus();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !searchBox.hidden) {
        closeSearch();
        searchToggle.focus();
      } else if (event.key === '/' && searchBox.hidden &&
        !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
        event.preventDefault();
        openSearch();
      }
    });

    document.addEventListener('click', (event) => {
      if (!searchBox.hidden && !event.target.closest('#header-search')) closeSearch();
    });
  }

  /* ---------- 5б. «Вы недавно смотрели» ---------- */

  const RECENT_KEY = 'shop_recent';
  const RECENT_MAX = 6;
  const RECENT_SHOWN = 3;
  let currentProductId = null;

  const Recent = {
    list() {
      const ids = store.get(RECENT_KEY, []);
      return Array.isArray(ids) ? ids.filter((id) => findProduct(id)) : [];
    },
    add(id) {
      store.set(RECENT_KEY, [id, ...this.list().filter((item) => item !== id)].slice(0, RECENT_MAX));
    },
    clear() {
      store.remove(RECENT_KEY);
    }
  };

  function renderRecent() {
    const section = $('#recent');
    const grid = $('#recent-grid');
    if (!section || !grid) return;
    const items = Recent.list()
      .filter((id) => id !== currentProductId)
      .slice(0, RECENT_SHOWN)
      .map(findProduct);
    section.hidden = items.length === 0;
    grid.innerHTML = items.map((item) => cardHtml(item)).join('');
    refreshFavUi();
  }

  const recentClear = $('#recent-clear');
  if (recentClear) {
    recentClear.addEventListener('click', () => {
      Recent.clear();
      renderRecent();
      showToast('История просмотров очищена.');
    });
  }

  /* ---------- 5в. Отзывы о магазине (страница «Контакты») ---------- */

  const reviewsList = $('#reviews-list');
  const reviewForm = $('#review-form');
  if (reviewsList && reviewForm) {
    const REVIEWS_KEY = 'shop_store_reviews';
    const REVIEWS_PAGE = 4;
    const seedReviews = [
      { id: 's1', name: 'Александр', rating: 5, date: '2026-10-15', text: 'Оставил заявку вечером, а утром уже позвонил менеджер. Всё объяснили по характеристикам и срокам.' },
      { id: 's2', name: 'Мария', rating: 4, date: '2026-10-18', text: 'Удобный сайт и быстрый ответ в чате. Хотелось бы больше вариантов по цветам.' },
      { id: 's3', name: 'Дмитрий', rating: 5, date: '2026-11-02', text: 'Сдал старый смартфон по trade-in, скидку посчитали честно. Рекомендую.' }
    ];
    const summaryEl = $('#reviews-summary');
    const moreButton = $('#reviews-more');
    const errorEl = $('#rv-error');
    let expanded = false;

    const loadReviews = () => {
      const saved = store.get(REVIEWS_KEY, null);
      return Array.isArray(saved) ? saved : seedReviews;
    };
    const rate = (review) => Math.min(5, Math.max(1, Math.round(Number(review.rating)) || 5));
    const plural = (n, one, few, many) => {
      const m10 = n % 10;
      const m100 = n % 100;
      if (m10 === 1 && m100 !== 11) return one;
      if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
      return many;
    };
    const formatDate = (iso) => {
      const date = new Date(iso);
      return Number.isNaN(date.getTime())
        ? '' : date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
    };

    const renderReviews = () => {
      const reviews = loadReviews().slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
      const shown = expanded ? reviews : reviews.slice(0, REVIEWS_PAGE);
      reviewsList.innerHTML = shown.map((review) => `
        <article class="review">
          <div class="review__header">
            <h3 class="review__author">${escapeHtml(String(review.name))}</h3>
            <span class="review__rating" aria-label="Оценка ${rate(review)} из 5">${'★'.repeat(rate(review))}${'☆'.repeat(5 - rate(review))}</span>
          </div>
          <p class="review__date">${formatDate(review.date)}</p>
          <p class="review__text">${escapeHtml(String(review.text))}</p>
        </article>`).join('');
      if (summaryEl) {
        const average = reviews.reduce((sum, review) => sum + rate(review), 0) / (reviews.length || 1);
        summaryEl.textContent = reviews.length
          ? `Средняя оценка ${average.toFixed(1).replace('.', ',')} из 5 · ${reviews.length} ${plural(reviews.length, 'отзыв', 'отзыва', 'отзывов')}`
          : 'Пока нет отзывов — станьте первым.';
      }
      if (moreButton) {
        moreButton.hidden = reviews.length <= REVIEWS_PAGE;
        moreButton.textContent = expanded ? 'Скрыть' : `Показать все (${reviews.length})`;
      }
    };

    if (moreButton) {
      moreButton.addEventListener('click', () => {
        expanded = !expanded;
        renderReviews();
      });
    }

    reviewForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const name = $('#rv-name').value.trim();
      const text = $('#rv-text').value.trim();
      const rating = parseInt($('#rv-rating').value, 10);
      let message = '';
      if (name.length < 2) message = 'Введите имя (минимум 2 символа).';
      else if (text.length < 10) message = 'Напишите отзыв подробнее (минимум 10 символов).';
      else if (!(rating >= 1 && rating <= 5)) message = 'Выберите оценку.';
      errorEl.textContent = message;
      errorEl.hidden = !message;
      if (message) return;

      store.set(REVIEWS_KEY, [{ id: 'r' + Date.now(), name, rating, date: new Date().toISOString(), text }, ...loadReviews()]);
      reviewForm.reset();
      expanded = false;
      renderReviews();
      showToast('Спасибо! Ваш отзыв добавлен.');
    });

    renderReviews();
  }

  /* ---------- 6. Каталог: фильтры и сортировка ---------- */

  const catalogGrid = $('#catalog-grid');
  if (catalogGrid) {
    const form = $('#filters-form');
    const countEl = $('#catalog-count');
    const emptyEl = $('#catalog-empty');
    const sortSelect = $('#catalog-sort');
    const cards = $$('.product-card', catalogGrid);

    const params = new URLSearchParams(location.search);
    const startCat = params.get('cat');
    if (startCat) {
      const box = $(`input[name="category"][value="${startCat}"]`, form);
      if (box) box.checked = true;
    }

    const applyFilters = () => {
      const checked = $$('input[name="category"]:checked', form).map((input) => input.value);
      const from = parseInt($('#price-from').value, 10);
      const to = parseInt($('#price-to').value, 10);
      let visible = 0;

      cards.forEach((card) => {
        const price = Number(card.dataset.price);
        const matchCat = !checked.length || checked.includes(card.dataset.cat);
        const matchFrom = Number.isNaN(from) || price >= from;
        const matchTo = Number.isNaN(to) || price <= to;
        const show = matchCat && matchFrom && matchTo;
        card.hidden = !show;
        if (show) visible += 1;
      });

      const order = sortSelect ? sortSelect.value : 'default';
      cards.forEach((card, index) => {
        let position = index;
        if (order === 'asc') position = Number(card.dataset.price);
        if (order === 'desc') position = -Number(card.dataset.price);
        card.style.order = String(position);
      });

      countEl.textContent = `Найдено: ${visible}`;
      emptyEl.hidden = visible !== 0;
    };

    form.addEventListener('input', applyFilters);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      applyFilters();
    });
    form.addEventListener('reset', () => setTimeout(applyFilters, 0));
    if (sortSelect) sortSelect.addEventListener('change', applyFilters);
    applyFilters();
  }

  /* ---------- 7. Страница товара ---------- */

  const productPage = $('#product-page');
  if (productPage) {
    const params = new URLSearchParams(location.search);
    const product = findProduct(params.get('id')) || findProduct('iphone-18-duo');

    if (product) {
      $('#pp-category').textContent = product.catName;
      $('#pp-title').textContent = product.name;
      $('#pp-breadcrumb').textContent = product.name;
      $('#pp-price').innerHTML = formatPrice(product.price) +
        (product.old ? ` <span class="product-card__old-price">${formatPrice(product.old)}</span>` : '');
      $('#pp-desc').textContent = product.desc;

      const media = $('#pp-media');
      media.className = `product-page__media product-page__media--${product.media}`;
      const oldPicture = $('#pp-image').closest('picture') || $('#pp-image');
      oldPicture.outerHTML = pictureHtml(product.img, product.name, {
        className: 'product-page__image',
        id: 'pp-image',
        eager: true,
        sizes: '(max-width: 1000px) 92vw, 600px'
      });

      /* СЕО: заголовок, описание, canonical, Open Graph и разметка Product для выбранного товара */
      const pageUrl = new URL('product.html?id=' + product.id, document.baseURI.split('?')[0]).href;
      const imageUrl = new URL(product.img, document.baseURI).href;
      const seoDescription = (product.desc.length > 150 ? product.desc.slice(0, 147) + '…' : product.desc) +
        ' Цена: ' + formatPrice(product.price);
      const setMeta = (selector, value) => {
        const element = $(selector);
        if (element) { element.setAttribute('content', value); }
      };
      document.title = `${product.name} — купить, цена ${formatPrice(product.price)} | ShopProject`;
      setMeta('meta[name="description"]', seoDescription);
      setMeta('meta[property="og:title"]', document.title);
      setMeta('meta[property="og:description"]', seoDescription);
      setMeta('meta[property="og:url"]', pageUrl);
      setMeta('meta[property="og:image"]', imageUrl);
      setMeta('meta[name="twitter:title"]', document.title);
      setMeta('meta[name="twitter:description"]', seoDescription);
      setMeta('meta[name="twitter:image"]', imageUrl);
      const canonical = $('link[rel="canonical"]');
      if (canonical) { canonical.href = pageUrl; }
      const ld = $('#product-jsonld');
      if (ld) {
        const availability = product.specs.find((spec) => spec[0] === 'Наличие');
        ld.textContent = JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: product.name,
          description: product.desc,
          image: imageUrl,
          category: product.catName,
          url: pageUrl,
          offers: {
            '@type': 'Offer',
            price: product.price,
            priceCurrency: 'RUB',
            url: pageUrl,
            availability: availability && availability[1] === 'В наличии'
              ? 'https://schema.org/InStock' : 'https://schema.org/PreOrder'
          }
        });
      }

      $('#pp-order').href = `order.html?product=${product.id}`;
      const favButton = $('#pp-fav');
      favButton.dataset.fav = product.id;

      $('#pp-facts').innerHTML = product.specs.slice(0, 3)
        .map((spec) => `<li><strong>${escapeHtml(spec[0])}:</strong> ${escapeHtml(spec[1])}</li>`).join('');
      $('#pp-specs').innerHTML = product.specs
        .map((spec) => `<tr><td class="product-table__cell">${escapeHtml(spec[0])}</td><td class="product-table__cell">${escapeHtml(spec[1])}</td></tr>`)
        .join('');

      const related = $('#related-grid');
      if (related) {
        related.innerHTML = PRODUCTS.filter((item) => item.id !== product.id)
          .sort((a, b) => (a.cat === product.cat ? -1 : 0) - (b.cat === product.cat ? -1 : 0))
          .slice(0, 3).map((item) => cardHtml(item)).join('');
      }

      currentProductId = product.id;
      Recent.add(product.id);
    }
  }

  /* ---------- 8. Личный кабинет ---------- */

  const accountRoot = $('#account-root');
  if (accountRoot) {
    const authView = $('#auth-view');
    const cabinetView = $('#cabinet-view');
    const loginForm = $('#login-form');
    const registerForm = $('#register-form');
    const authTabs = $$('[data-auth-tab]');
    const authError = $('#auth-error');

    const setAuthTab = (name) => {
      authTabs.forEach((tab) => tab.setAttribute('aria-pressed', String(tab.dataset.authTab === name)));
      loginForm.hidden = name !== 'login';
      registerForm.hidden = name !== 'register';
      authError.hidden = true;
    };
    authTabs.forEach((tab) => tab.addEventListener('click', () => setAuthTab(tab.dataset.authTab)));

    const showAuthError = (text) => {
      authError.textContent = text;
      authError.hidden = false;
    };

    loginForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(loginForm);
      const result = Auth.login({ email: data.get('email'), password: data.get('password') });
      if (!result.ok) return showAuthError(result.error);
      renderAccount();
    });

    registerForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(registerForm);
      if (String(data.get('password')).length < 6) {
        return showAuthError('Пароль должен быть не короче 6 символов.');
      }
      const result = Auth.register({ name: data.get('name'), email: data.get('email'), password: data.get('password') });
      if (!result.ok) return showAuthError(result.error);
      renderAccount();
    });

    const tabButtons = $$('[data-cabinet-tab]');
    const panels = $$('[data-cabinet-panel]');

    const showTab = (name) => {
      const valid = panels.some((panel) => panel.dataset.cabinetPanel === name) ? name : 'profile';
      tabButtons.forEach((button) => {
        if (button.dataset.cabinetTab === valid) {
          button.setAttribute('aria-current', 'page');
        } else {
          button.removeAttribute('aria-current');
        }
      });
      panels.forEach((panel) => { panel.hidden = panel.dataset.cabinetPanel !== valid; });
      history.replaceState(null, '', '#' + valid);
    };
    tabButtons.forEach((button) => button.addEventListener('click', () => showTab(button.dataset.cabinetTab)));

    const renderFavorites = () => {
      const grid = $('#fav-grid');
      const empty = $('#fav-empty');
      const items = Favs.list().map(findProduct).filter(Boolean);
      grid.innerHTML = items.map((item) => cardHtml(item)).join('');
      grid.hidden = items.length === 0;
      empty.hidden = items.length !== 0;
      refreshFavUi();
    };

    const renderOrders = () => {
      const user = Auth.current();
      const list = $('#orders-list');
      const empty = $('#orders-empty');
      const orders = store.get('shop_orders', [])
        .filter((order) => order.userId === user.id || order.email === user.email)
        .reverse();
      list.innerHTML = orders.map((order) => `
        <li class="orders-list__item">
          <div class="orders-list__head"><span>${escapeHtml(order.product || 'Консультация')}</span><span>${escapeHtml(order.date)}</span></div>
          <p class="orders-list__meta">Тема: ${escapeHtml(order.topic || '—')} · Телефон: ${escapeHtml(order.phone)}</p>
          ${order.comment ? `<p class="orders-list__meta">Комментарий: ${escapeHtml(order.comment)}</p>` : ''}
        </li>`).join('');
      list.hidden = orders.length === 0;
      empty.hidden = orders.length !== 0;
    };

    function renderAccount() {
      const user = Auth.current();
      const accountLink = $('.account-link');
      if (!user) {
        authView.hidden = false;
        cabinetView.hidden = true;
        setAuthTab('login');
        refreshFavUi();
        return;
      }
      authView.hidden = true;
      cabinetView.hidden = false;
      $('#cabinet-avatar').textContent = (user.name || '?').charAt(0).toUpperCase();
      $('#cabinet-name').textContent = user.name;
      $('#cabinet-email').textContent = user.email;
      const profile = $('#profile-form');
      profile.elements.name.value = user.name;
      profile.elements.email.value = user.email;
      profile.elements.phone.value = user.phone || '';
      profile.elements.city.value = user.city || '';
      if (accountLink) accountLink.setAttribute('aria-label', 'Личный кабинет: ' + user.name);
      renderFavorites();
      renderOrders();
      showTab(location.hash.replace('#', '') || 'profile');
    }

    $('#profile-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const name = form.elements.name.value.trim();
      if (name.length < 2) {
        form.elements.name.setAttribute('aria-invalid', 'true');
        return;
      }
      form.elements.name.removeAttribute('aria-invalid');
      Auth.update({ name, phone: form.elements.phone.value.trim(), city: form.elements.city.value.trim() });
      $('#cabinet-name').textContent = name;
      $('#cabinet-avatar').textContent = name.charAt(0).toUpperCase();
      showToast('Профиль сохранён.');
    });

    $('#logout-btn').addEventListener('click', () => {
      Auth.logout();
      history.replaceState(null, '', location.pathname);
      renderAccount();
      showToast('Вы вышли из аккаунта.');
    });

    document.addEventListener('favs:changed', () => {
      if (Auth.current()) renderFavorites();
    });
    window.addEventListener('hashchange', () => {
      if (Auth.current()) showTab(location.hash.replace('#', '') || 'profile');
    });

    renderAccount();
  }

  renderRecent();
  refreshFavUi();

  /* ---------- 9. Заявка и модальное окно ---------- */

  const orderDialog = $('#order-dialog');
  const orderForm = $('#order-form');
  const successMessage = $('#success-message');
  const selectedProductInput = $('#selected-product');
  let messageTimer;

  function clearErrors() {
    if (!orderForm) return;
    Array.from(orderForm.elements).forEach((element) => element.removeAttribute('aria-invalid'));
  }

  if (orderDialog) {
    $$('.product-card__button, [data-order-product]').forEach((button) => {
      button.addEventListener('click', () => {
        if (selectedProductInput) selectedProductInput.value = button.dataset.product || button.dataset.orderProduct;
        orderDialog.showModal();
      });
    });

    orderDialog.addEventListener('click', (event) => {
      const isCloseButton = event.target.closest('[data-close-dialog]');
      const isBackdrop = event.target === orderDialog;
      if (isCloseButton || isBackdrop) orderDialog.close();
    });

    orderDialog.addEventListener('close', () => {
      if (orderForm) orderForm.reset();
      clearErrors();
    });
  }

  // На странице заявки: выбираем товар из адреса ?product=
  const productSelect = $('#order-product');
  if (productSelect) {
    const wanted = new URLSearchParams(location.search).get('product');
    if (wanted && $(`option[value="${wanted}"]`, productSelect)) productSelect.value = wanted;
    const user = Auth.current();
    if (user && orderForm) {
      orderForm.elements.name.value = user.name;
      orderForm.elements.email.value = user.email;
      if (user.phone && orderForm.elements.phone) orderForm.elements.phone.value = user.phone;
    }
  }

  if (orderForm) {
    orderForm.addEventListener('submit', (event) => {
      event.preventDefault();
      clearErrors();

      if (!orderForm.checkValidity()) {
        Array.from(orderForm.elements).forEach((element) => {
          if (element.willValidate && !element.checkValidity()) element.setAttribute('aria-invalid', 'true');
        });
        orderForm.reportValidity();
        return;
      }

      // Сохраняем заявку: она появится в личном кабинете
      const data = new FormData(orderForm);
      const topicSelect = orderForm.elements.topic;
      const productName = productSelect
        ? productSelect.options[productSelect.selectedIndex].text
        : (data.get('selected-product') || '');
      const orders = store.get('shop_orders', []);
      orders.push({
        id: 'o' + Date.now(),
        userId: Auth.id(),
        date: new Date().toLocaleDateString('ru-RU'),
        product: productName,
        name: data.get('name'),
        email: String(data.get('email')).trim().toLowerCase(),
        phone: data.get('phone'),
        topic: topicSelect && topicSelect.selectedIndex > 0 ? topicSelect.options[topicSelect.selectedIndex].text : '',
        comment: data.get('comment') || ''
      });
      store.set('shop_orders', orders);

      orderForm.reset();
      if (orderDialog) orderDialog.close();

      if (successMessage) {
        successMessage.hidden = false;
        clearTimeout(messageTimer);
        messageTimer = setTimeout(() => { successMessage.hidden = true; }, 4000);
      }
    });
  }

  /* ---------- 10. Эффект: бегущие цифры ---------- */

  function runCounter(element) {
    const target = Number(element.dataset.count);
    const suffix = element.dataset.suffix || '';
    const duration = 2000;

    if (reduceMotion) {
      element.textContent = target.toLocaleString('ru-RU') + suffix;
      return;
    }

    const start = performance.now();
    const tick = (now) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      element.textContent = Math.round(target * eased).toLocaleString('ru-RU') + suffix;
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  const counters = $$('[data-count]');
  if (counters.length) {
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            runCounter(entry.target);
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.4 });
      counters.forEach((counter) => observer.observe(counter));
    } else {
      counters.forEach(runCounter);
    }
  }

  /* ---------- 11. Виджет чата поддержки ---------- */

  const chat = $('#chat');
  if (chat) {
    const toggle = $('#chat-toggle');
    const panel = $('#chat-panel');
    const messages = $('#chat-messages');
    const chips = $('#chat-chips');
    const form = $('#chat-form');
    const input = $('#chat-input');
    const dot = $('.chat__dot', chat);

    const BOT_LINK_ORDER = { href: 'order.html', text: 'Оставить заявку' };
    const FAQ = [
      { keys: ['привет', 'здравств', 'добрый', 'hello'], text: 'Здравствуйте! Рад помочь. Спросите про доставку, гарантию, оплату или trade-in.' },
      { keys: ['достав', 'курьер', 'привез'], text: 'Доставляем по Москве от 1 дня, по России — 2–5 дней. При заказе от 50 000 руб. доставка бесплатная.' },
      { keys: ['гарант', 'брак', 'ремонт'], text: 'На всю технику действует гарантия 12 месяцев. Если что-то пойдёт не так — заменим или отремонтируем.' },
      { keys: ['оплат', 'карт', 'рассроч', 'кредит'], text: 'Принимаем карты, СБП и наличные при получении. Есть рассрочка до 12 месяцев.' },
      { keys: ['trade', 'трейд', 'обмен', 'старый'], text: 'Принимаем старую технику в зачёт новой. Назовите модель — подскажем примерную стоимость.' },
      { keys: ['цен', 'стоит', 'сколько'], text: 'Все цены есть в каталоге. Подскажите, какая модель интересует, — уточню наличие.', link: { href: 'catalog.html', text: 'Открыть каталог' } },
      { keys: ['оператор', 'человек', 'менеджер', 'позвон'], text: 'Оставьте заявку — менеджер свяжется с вами в рабочее время (пн–пт, 9:00–18:00).', link: BOT_LINK_ORDER },
      { keys: ['спасибо', 'благодар'], text: 'Всегда пожалуйста! Если появятся вопросы — пишите.' }
    ];
    const FALLBACK = 'Не совсем понял вопрос. Выберите тему ниже или оставьте заявку — менеджер ответит лично.';
    const GREETING = 'Здравствуйте! Я помощник ShopProject. Чем могу помочь?';
    const CHIPS = ['Доставка', 'Гарантия', 'Оплата', 'Trade-in', 'Позвать оператора'];

    let history = store.get('shop_chat', []);

    const append = (from, text, link, save = true) => {
      const bubble = document.createElement('div');
      bubble.className = `chat__msg chat__msg--${from}`;
      bubble.appendChild(document.createTextNode(text));
      if (link) {
        bubble.appendChild(document.createElement('br'));
        const a = document.createElement('a');
        a.href = link.href;
        a.textContent = link.text;
        bubble.appendChild(a);
      }
      messages.appendChild(bubble);
      messages.scrollTop = messages.scrollHeight;
      if (save) {
        history.push({ from, text, link: link || null });
        store.set('shop_chat', history.slice(-60));
      }
    };

    const answer = (question) => {
      const lower = question.toLowerCase();
      return FAQ.find((item) => item.keys.some((key) => lower.includes(key)))
        || { text: FALLBACK, link: BOT_LINK_ORDER };
    };

    const reply = (question) => {
      const typing = document.createElement('div');
      typing.className = 'chat__typing';
      typing.innerHTML = '<span></span><span></span><span></span>';
      messages.appendChild(typing);
      messages.scrollTop = messages.scrollHeight;
      setTimeout(() => {
        typing.remove();
        const found = answer(question);
        append('bot', found.text, found.link);
      }, reduceMotion ? 0 : 900);
    };

    const send = (text) => {
      const clean = text.trim();
      if (!clean) return;
      append('user', clean);
      reply(clean);
    };

    CHIPS.forEach((label) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chat__chip';
      chip.textContent = label;
      chip.addEventListener('click', () => send(label));
      chips.appendChild(chip);
    });

    if (!history.length) {
      history = [];
      setTimeout(() => { if (dot && panel.hidden) dot.hidden = false; }, 4000);
    }
    history.forEach((item) => append(item.from, item.text, item.link, false));

    let closeTimer;
    const openChat = () => {
      clearTimeout(closeTimer);
      panel.hidden = false;
      requestAnimationFrame(() => panel.classList.add('is-open'));
      toggle.setAttribute('aria-expanded', 'true');
      if (dot) dot.hidden = true;
      if (!history.length) append('bot', GREETING);
      setTimeout(() => input.focus(), 250);
    };
    const closeChat = () => {
      panel.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      closeTimer = setTimeout(() => { panel.hidden = true; }, 250);
      toggle.focus();
    };

    toggle.addEventListener('click', () => (panel.hidden ? openChat() : closeChat()));
    $('#chat-close').addEventListener('click', closeChat);
    panel.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeChat();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      send(input.value);
      input.value = '';
    });
    $$('[data-open-chat]').forEach((button) => button.addEventListener('click', () => {
      if (panel.hidden) openChat();
    }));
  }
})();