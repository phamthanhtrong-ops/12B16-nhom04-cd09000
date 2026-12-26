(() => {
  'use strict';

  const DATA_URL = new URL('./nongsan.json', document.currentScript.src).href;
  const STORAGE_KEYS = {
    favorites: 'nsvl_favorites_v1',
    statistics: 'nsvl_statistics_v1',
    feedback: 'nsvl_feedback_v1'
  };

  const state = {
    data: null,
    products: [],
    mapPoints: [],
    statistics: [],
    favorites: new Set(),
    showFavoritesOnly: false,
    activeMapId: null
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  function readStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (error) {
      console.warn(`Không đọc được localStorage (${key}):`, error);
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.warn(`Không lưu được localStorage (${key}):`, error);
      showToast('Trình duyệt không cho phép lưu dữ liệu trên thiết bị này.');
      return false;
    }
  }

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function normalizeText(value) {
    return String(value ?? '')
      .toLocaleLowerCase('vi')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  }

  function safeExternalUrl(value) {
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  }

  function formatNumber(value, maximumFractionDigits = 2) {
    return new Intl.NumberFormat('vi-VN', { maximumFractionDigits }).format(value);
  }

  function formatCurrency(value) {
    return `${formatNumber(value, 0)} đồng`;
  }

  function showToast(message) {
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 2600);
  }

  function setText(selector, value) {
    const element = $(selector);
    if (element) element.textContent = value;
  }

  function renderLoadError(error) {
    const grid = $('#productGrid');
    if (grid) {
      const isFile = location.protocol === 'file:';
      grid.innerHTML = `
        <div class="load-error" role="alert">
          <strong>Không tải được dữ liệu nông sản.</strong>
          <p>${isFile
            ? 'Bạn đang mở website bằng file://. Trình duyệt thường chặn fetch() đọc JSON theo cách này. Hãy mở thư mục dự án bằng VS Code và chạy index.html với Live Server.'
            : 'Hãy kiểm tra xem tệp nongsan.json đã được tải lên máy chủ đúng vị trí, đúng chữ hoa/chữ thường và máy chủ có cho phép truy cập tệp JSON hay không.'}</p>
          <p class="error-detail">Chi tiết: ${escapeHTML(error?.message || 'Lỗi không xác định')}</p>
          <button class="btn btn-outline" type="button" id="retryData">Thử tải lại</button>
        </div>`;
      $('#retryData')?.addEventListener('click', loadData);
    }
    setText('#resultCount', 'Dữ liệu chưa được tải');
    setText('#totalProducts', '—');
    renderSeasonFallback();
    renderChart();
  }

  async function loadData() {
    const grid = $('#productGrid');
    if (grid) grid.innerHTML = '<div class="loading-state">Đang tải danh mục nông sản…</div>';
    try {
      const response = await fetch(DATA_URL, { cache: 'no-store' });
      if (!response.ok) throw new Error(`Máy chủ trả về HTTP ${response.status} khi tải ${DATA_URL}`);
      const data = await response.json();
      if (!data || !Array.isArray(data.products)) {
        throw new Error('Tệp JSON không đúng cấu trúc: cần có mảng products.');
      }

      state.data = data;
      state.products = data.products;
      state.mapPoints = Array.isArray(data.mapPoints) ? data.mapPoints : [];
      state.statistics = Array.isArray(data.statistics) ? data.statistics : [];
      state.favorites = new Set(readStorage(STORAGE_KEYS.favorites, []));

      initializeCatalog();
      renderProducts();
      renderFavorites();
      initializeMap();
      initializeSeasonCalendar();
      initializeChart();
      updateCounters();
    } catch (error) {
      console.error('Lỗi tải dữ liệu website:', error);
      renderLoadError(error);
    }
  }

  function updateCounters() {
    setText('#totalProducts', state.products.length);
    setText('#favoriteCount', state.favorites.size);
    setText('#savedTotal', `${state.favorites.size} mục`);
  }

  function initializeCatalog() {
    const typeFilter = $('#typeFilter');
    if (typeFilter) {
      const current = typeFilter.value;
      const types = [...new Set(state.products.map((item) => item.type).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, 'vi'));
      typeFilter.innerHTML = '<option value="">Tất cả loại</option>' + types
        .map((type) => `<option value="${escapeHTML(type)}">${escapeHTML(type)}</option>`).join('');
      if (types.includes(current)) typeFilter.value = current;
    }

    $('#searchInput')?.addEventListener('input', renderProducts);
    $('#regionFilter')?.addEventListener('change', renderProducts);
    $('#typeFilter')?.addEventListener('change', renderProducts);
    $('#sortSelect')?.addEventListener('change', renderProducts);
    $('#favoritesToggle')?.addEventListener('click', () => {
      state.showFavoritesOnly = !state.showFavoritesOnly;
      const button = $('#favoritesToggle');
      button?.setAttribute('aria-pressed', String(state.showFavoritesOnly));
      button?.classList.toggle('active', state.showFavoritesOnly);
      renderProducts();
    });
    $('#resetFilters')?.addEventListener('click', resetFilters);
    $('#emptyReset')?.addEventListener('click', resetFilters);
    $('#productGrid')?.addEventListener('click', handleProductGridClick);
    $('#savedProducts')?.addEventListener('click', handleSavedClick);
    $('#closeDialog')?.addEventListener('click', () => $('#detailDialog')?.close());
    $('#detailDialog')?.addEventListener('click', (event) => {
      if (event.target === $('#detailDialog')) $('#detailDialog').close();
    });
  }

  function resetFilters() {
    if ($('#searchInput')) $('#searchInput').value = '';
    if ($('#regionFilter')) $('#regionFilter').value = '';
    if ($('#typeFilter')) $('#typeFilter').value = '';
    if ($('#sortSelect')) $('#sortSelect').value = 'name-asc';
    state.showFavoritesOnly = false;
    $('#favoritesToggle')?.setAttribute('aria-pressed', 'false');
    $('#favoritesToggle')?.classList.remove('active');
    renderProducts();
  }

  function renderProducts() {
    const grid = $('#productGrid');
    if (!grid) return;

    const query = normalizeText($('#searchInput')?.value || '');
    const region = $('#regionFilter')?.value || '';
    const type = $('#typeFilter')?.value || '';
    const sort = $('#sortSelect')?.value || 'name-asc';

    let filtered = state.products.filter((product) => {
      const searchable = normalizeText([
        product.name, product.region, product.type, product.description,
        product.varieties, ...(product.keywords || [])
      ].join(' '));
      return (!query || searchable.includes(query))
        && (!region || product.region === region)
        && (!type || product.type === type)
        && (!state.showFavoritesOnly || state.favorites.has(product.id));
    });

    filtered.sort((a, b) => {
      if (sort === 'name-desc') return b.name.localeCompare(a.name, 'vi');
      if (sort === 'region') return a.region.localeCompare(b.region, 'vi') || a.name.localeCompare(b.name, 'vi');
      if (sort === 'type') return a.type.localeCompare(b.type, 'vi') || a.name.localeCompare(b.name, 'vi');
      return a.name.localeCompare(b.name, 'vi');
    });

    setText('#resultCount', `Hiển thị ${filtered.length}/${state.products.length} nông sản`);
    const empty = $('#emptyState');
    if (empty) empty.classList.toggle('hidden', filtered.length !== 0);
    grid.innerHTML = filtered.map((product, index) => {
      const saved = state.favorites.has(product.id);
      return `
        <article class="product-card" style="--card-index:${index % 8}">
          <div class="product-card-top"><span class="product-type">${escapeHTML(product.type)}</span>
            <button class="favorite-button ${saved ? 'saved' : ''}" type="button" data-action="favorite" data-id="${escapeHTML(product.id)}" aria-label="${saved ? 'Bỏ lưu' : 'Lưu'} ${escapeHTML(product.name)}" aria-pressed="${saved}">${saved ? '★' : '☆'}</button>
          </div>
          <div class="product-symbol" aria-hidden="true">${getProductEmoji(product.type, product.name)}</div>
          <p class="product-region">${escapeHTML(product.region)}</p>
          <h3>${escapeHTML(product.name)}</h3>
          <p class="product-description">${escapeHTML(product.description)}</p>
          <div class="product-card-bottom"><span class="product-id">MÃ ${escapeHTML(product.id)}</span>
            <button class="detail-button" type="button" data-action="detail" data-id="${escapeHTML(product.id)}">Xem thông tin <span>↗</span></button>
          </div>
        </article>`;
    }).join('');
    updateCounters();
  }

  function getProductEmoji(type, name) {
    const text = normalizeText(`${type} ${name}`);
    if (text.includes('thuy san') || text.includes('tom') || text.includes('cua') || text.includes('ngheu')) return '🦐';
    if (text.includes('dua')) return '🥥';
    if (text.includes('lua') || text.includes('luong thuc') || text.includes('khoai')) return '🌾';
    if (text.includes('buoi') || text.includes('cam')) return '🍊';
    if (text.includes('sau rieng')) return '🥭';
    if (text.includes('nhan')) return '🍇';
    return '🌱';
  }

  function handleProductGridClick(event) {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const product = state.products.find((item) => item.id === button.dataset.id);
    if (!product) return;
    if (button.dataset.action === 'favorite') toggleFavorite(product.id);
    if (button.dataset.action === 'detail') openProductDetail(product);
  }

  function toggleFavorite(id) {
    if (state.favorites.has(id)) state.favorites.delete(id);
    else state.favorites.add(id);
    writeStorage(STORAGE_KEYS.favorites, [...state.favorites]);
    renderProducts();
    renderFavorites();
    updateCounters();
    showToast(state.favorites.has(id) ? 'Đã thêm vào danh sách yêu thích.' : 'Đã bỏ khỏi danh sách yêu thích.');
  }

  function renderFavorites() {
    const container = $('#savedProducts');
    if (!container) return;
    const products = state.products.filter((item) => state.favorites.has(item.id));
    setText('#savedTotal', `${products.length} mục`);
    setText('#favoriteCount', products.length);
    container.innerHTML = products.length ? products.map((item) => `
      <div class="saved-product-item">
        <div><strong>${escapeHTML(item.name)}</strong><small>${escapeHTML(item.region)}</small></div>
        <button type="button" data-saved-remove="${escapeHTML(item.id)}" aria-label="Bỏ lưu ${escapeHTML(item.name)}">×</button>
      </div>`).join('') : '<p class="muted">Bạn chưa lưu nông sản nào.</p>';
  }

  function handleSavedClick(event) {
    const button = event.target.closest('[data-saved-remove]');
    if (button) toggleFavorite(button.dataset.savedRemove);
  }

  function openProductDetail(product) {
    const dialog = $('#detailDialog');
    const content = $('#detailContent');
    if (!dialog || !content) return;
    const sourceUrl = safeExternalUrl(product.sourceUrl);
    content.innerHTML = `
      <div class="detail-kicker">${escapeHTML(product.region)} · ${escapeHTML(product.id)}</div>
      <div class="detail-symbol">${getProductEmoji(product.type, product.name)}</div>
      <h2 id="detailTitle">${escapeHTML(product.name)}</h2>
      <span class="product-type detail-type">${escapeHTML(product.type)}</span>
      <p class="detail-description">${escapeHTML(product.description)}</p>
      <div class="detail-info-grid">
        <div><small>Giống / nhóm</small><strong>${escapeHTML(product.varieties || 'Chưa có dữ liệu')}</strong></div>
        <div><small>Mùa vụ</small><strong>${escapeHTML(product.seasonNote || 'Chưa có dữ liệu xác thực')}</strong></div>
        <div><small>Sản lượng tham khảo</small><strong>${product.yield == null ? 'Chưa có dữ liệu xác thực' : escapeHTML(product.yield)}</strong></div>
        <div><small>Giá tham khảo</small><strong>${product.price == null ? 'Chưa có dữ liệu xác thực' : escapeHTML(product.price)}</strong></div>
      </div>
      <div class="detail-source"><strong>Nguồn và kiểm chứng</strong><p>${escapeHTML(product.verification || 'Cần kiểm tra nguồn trước khi sử dụng.')}</p>
        ${sourceUrl ? `<a href="${sourceUrl}" target="_blank" rel="noopener noreferrer">${escapeHTML(product.sourceName || 'Mở nguồn tham khảo')} ↗</a>` : '<span class="muted">Chưa có đường dẫn nguồn trực tiếp trong dữ liệu.</span>'}
        <small>Ngày đối chiếu ghi trong dữ liệu: ${escapeHTML(product.checkedAt || 'Chưa ghi')}</small>
      </div>`;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function initializeMap() {
    const list = $('#mapList');
    if (!list) return;
    if (!state.mapPoints.length) {
      list.innerHTML = '<p class="muted">Chưa có địa điểm trong dữ liệu.</p>';
      return;
    }
    list.innerHTML = state.mapPoints.map((point, index) => `
      <button class="map-list-item ${index === 0 ? 'active' : ''}" type="button" data-map-id="${escapeHTML(point.id)}">
        <span class="map-list-number">${String(index + 1).padStart(2, '0')}</span>
        <span><strong>${escapeHTML(point.name)}</strong><small>${escapeHTML(point.region)}</small></span>
        <span class="map-list-arrow">↗</span>
      </button>`).join('');
    list.addEventListener('click', (event) => {
      const button = event.target.closest('[data-map-id]');
      if (button) selectMapPoint(button.dataset.mapId);
    });
    selectMapPoint(state.mapPoints[0].id);
  }

  function selectMapPoint(id) {
    const point = state.mapPoints.find((item) => item.id === id);
    if (!point) return;
    state.activeMapId = id;
    $$('.map-list-item').forEach((button) => button.classList.toggle('active', button.dataset.mapId === id));
    setText('#mapPointName', point.name);
    setText('#mapPointDescription', point.description);
    const query = point.mapQuery || `${point.name}, ${point.region}, Việt Nam`;
    const encoded = encodeURIComponent(query);
    const frame = $('#mapFrame');
    if (frame) frame.src = `https://www.google.com/maps?q=${encoded}&output=embed`;
    const directions = $('#mapDirections');
    if (directions) directions.href = `https://www.google.com/maps/dir/?api=1&destination=${encoded}`;
    const source = $('#mapSource');
    if (source) {
      source.href = `https://www.google.com/maps/search/?api=1&query=${encoded}`;
      source.textContent = 'Tìm địa điểm trên Google Maps ↗';
    }
  }

  function initializeSeasonCalendar() {
    const filter = $('#monthFilter');
    const summary = $('#seasonSummary');
    const grid = $('#seasonGrid');
    const records = Array.isArray(state.data?.seasonRecords) ? state.data.seasonRecords : [];
    const products = state.products;
    if (!filter || !grid || !summary) return;

    const months = [...new Set(records.flatMap((record) => record.months || []).map(Number))]
      .filter((month) => month >= 1 && month <= 12).sort((a, b) => a - b);
    filter.innerHTML = '<option value="">Tất cả tháng</option>' + months
      .map((month) => `<option value="${month}">Tháng ${month}</option>`).join('');
    filter.disabled = months.length === 0;
    filter.title = months.length ? '' : 'Chưa có mốc tháng dương lịch được xác thực.';

    function render() {
      const month = Number(filter.value || 0);
      const filteredRecords = records.filter((record) => !month || (record.months || []).includes(month));
      const items = filteredRecords.length ? filteredRecords : (records.length ? [] : products);
      setText('#seasonSummary', records.length
        ? `${filteredRecords.length} ghi chú mùa vụ có dữ liệu tháng${month ? ` trong tháng ${month}` : ''}.`
        : 'Chưa có mốc mùa vụ theo tháng dương lịch được xác thực trong tệp dữ liệu.');
      if (!items.length) {
        grid.innerHTML = '<div class="empty-utility"><span>◷</span><strong>Chưa có dữ liệu mùa vụ phù hợp</strong><p>Chỉ bổ sung tháng khi nhóm có nguồn tham khảo trực tiếp; không tự suy đoán lịch gieo trồng hoặc thu hoạch.</p></div>';
        return;
      }
      grid.innerHTML = items.map((item) => {
        const isProduct = Boolean(item.name && item.region);
        return `<article class="season-card"><span class="season-tag">${escapeHTML(isProduct ? item.type : (item.category || 'Mùa vụ'))}</span>
          <h4>${escapeHTML(item.name || item.crop || 'Sản phẩm')}</h4><p>${escapeHTML(item.region || '')}</p>
          <div class="season-months">${(item.months || []).length ? item.months.map((m) => `<span>Th${Number(m)}</span>`).join('') : '<span class="month-pending">Chưa có tháng xác thực</span>'}</div>
          <small>${escapeHTML(item.note || item.seasonNote || 'Cần tiếp tục kiểm chứng thông tin mùa vụ.')}</small></article>`;
      }).join('');
    }
    filter.addEventListener('change', render);
    render();
  }

  function renderSeasonFallback() {
    if ($('#seasonSummary')) setText('#seasonSummary', 'Không thể hiển thị mùa vụ vì chưa tải được dữ liệu JSON.');
    if ($('#seasonGrid')) $('#seasonGrid').innerHTML = '<div class="empty-utility"><strong>Chưa tải được dữ liệu</strong><p>Kiểm tra kết nối và thử tải lại trang.</p></div>';
  }

  function initializeChart() {
    const stored = readStorage(STORAGE_KEYS.statistics, []);
    state.userStatistics = Array.isArray(stored) ? stored : [];
    const all = getAllStatistics();
    const periods = [...new Set(all.map((item) => item.period).filter(Boolean))];
    const units = [...new Set(all.map((item) => item.unit).filter(Boolean))];
    populateSelect('#chartPeriod', periods, 'Tất cả kỳ thống kê');
    populateSelect('#chartUnit', units, 'Tất cả đơn vị');
    $('#chartPeriod')?.addEventListener('change', renderChart);
    $('#chartUnit')?.addEventListener('change', renderChart);
    $('#statForm')?.addEventListener('submit', addStatistic);
    $('#savedStats')?.addEventListener('click', removeStatistic);
    renderChart();
    renderSavedStatistics();
  }

  function populateSelect(selector, values, defaultLabel) {
    const select = $(selector);
    if (!select) return;
    select.innerHTML = `<option value="">${escapeHTML(defaultLabel)}</option>` + values
      .map((value) => `<option value="${escapeHTML(value)}">${escapeHTML(value)}</option>`).join('');
  }

  function getAllStatistics() {
    return [...(state.statistics || []), ...(state.userStatistics || [])]
      .filter((item) => Number.isFinite(Number(item.value)) && item.value !== null && item.value !== '');
  }

  function renderChart() {
    const area = $('#chartArea');
    if (!area) return;
    const period = $('#chartPeriod')?.value || '';
    const unit = $('#chartUnit')?.value || '';
    const all = getAllStatistics();
    const filtered = all.filter((item) => (!period || item.period === period) && (!unit || item.unit === unit));

    if (!filtered.length) {
      area.innerHTML = `<div class="chart-empty"><span>▥</span><strong>Chưa có số liệu đã kiểm chứng để vẽ biểu đồ</strong><p>Hiện tệp JSON chưa có giá trị thống kê kèm nguồn trực tiếp. Bạn có thể nhập số liệu nhóm đã kiểm chứng ở biểu mẫu bên dưới.</p></div>`;
      setText('#chartTitle', 'Chưa có dữ liệu');
      setText('#chartMeta', 'Chỉ hiển thị số liệu có nguồn và cùng đơn vị · cùng kỳ');
      return;
    }

    const max = Math.max(...filtered.map((item) => Number(item.value)), 1);
    area.innerHTML = `<div class="bar-chart">${filtered.map((item) => {
      const width = Math.max(2, Number(item.value) / max * 100);
      return `<div class="bar-row"><div class="bar-label"><strong>${escapeHTML(item.label)}</strong><span>${formatNumber(Number(item.value))} ${escapeHTML(item.unit)}</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${width}%"></div></div>
        <small>${escapeHTML(item.period)} · ${escapeHTML(item.region || 'Không ghi khu vực')}</small></div>`;
    }).join('')}</div>`;
    setText('#chartTitle', `${filtered.length} bản ghi thống kê`);
    setText('#chartMeta', `${unit || 'Nhiều đơn vị'} · ${period || 'Nhiều kỳ thống kê'} · nguồn được ghi trong từng bản ghi`);
  }

  function addStatistic(event) {
    event.preventDefault();
    const label = $('#statLabel')?.value.trim();
    const value = Number($('#statValue')?.value);
    const unit = $('#statUnit')?.value;
    const period = $('#statPeriod')?.value.trim();
    const source = safeExternalUrl($('#statSource')?.value.trim());
    const feedback = $('#statFeedback');

    if (!label || !period || !unit || !source || !Number.isFinite(value) || value < 0) {
      if (feedback) feedback.textContent = 'Vui lòng nhập đủ thông tin, giá trị không âm và URL nguồn bắt đầu bằng http:// hoặc https://.';
      return;
    }

    const item = {
      id: `USER-${Date.now()}`,
      label, value, unit, period, source,
      region: 'Do người dùng nhập',
      addedAt: new Date().toISOString()
    };
    state.userStatistics.push(item);
    if (writeStorage(STORAGE_KEYS.statistics, state.userStatistics)) {
      if (feedback) feedback.textContent = 'Đã lưu số liệu trên trình duyệt này.';
      $('#statForm').reset();
      refreshChartFilters();
      renderChart();
      renderSavedStatistics();
    } else if (feedback) {
      feedback.textContent = 'Không thể lưu số liệu. Hãy kiểm tra cài đặt lưu trữ của trình duyệt.';
    }
  }

  function refreshChartFilters() {
    const currentPeriod = $('#chartPeriod')?.value || '';
    const currentUnit = $('#chartUnit')?.value || '';
    const all = getAllStatistics();
    populateSelect('#chartPeriod', [...new Set(all.map((item) => item.period))], 'Tất cả kỳ thống kê');
    populateSelect('#chartUnit', [...new Set(all.map((item) => item.unit))], 'Tất cả đơn vị');
    if ($('#chartPeriod')) $('#chartPeriod').value = currentPeriod;
    if ($('#chartUnit')) $('#chartUnit').value = currentUnit;
  }

  function renderSavedStatistics() {
    const container = $('#savedStats');
    if (!container) return;
    if (!state.userStatistics.length) {
      container.innerHTML = '<p class="muted">Bạn chưa thêm số liệu nào trên thiết bị này.</p>';
      return;
    }
    container.innerHTML = `<h5>Số liệu đã thêm trên thiết bị</h5>${state.userStatistics.map((item) => `
      <div class="saved-stat-row"><span><strong>${escapeHTML(item.label)}</strong><small>${formatNumber(Number(item.value))} ${escapeHTML(item.unit)} · ${escapeHTML(item.period)}</small>
      <a href="${escapeHTML(item.source)}" target="_blank" rel="noopener noreferrer">Nguồn ↗</a></span>
      <button type="button" data-stat-remove="${escapeHTML(item.id)}" aria-label="Xóa ${escapeHTML(item.label)}">×</button></div>`).join('')}`;
  }

  function removeStatistic(event) {
    const button = event.target.closest('[data-stat-remove]');
    if (!button) return;
    state.userStatistics = state.userStatistics.filter((item) => item.id !== button.dataset.statRemove);
    writeStorage(STORAGE_KEYS.statistics, state.userStatistics);
    refreshChartFilters();
    renderChart();
    renderSavedStatistics();
    showToast('Đã xóa số liệu khỏi thiết bị này.');
  }

  function initializeCalculator() {
    const form = $('#calculatorForm');
    if (!form) return;
    ['#areaInput', '#yieldInput', '#priceInput', '#priceUnit'].forEach((selector) => {
      $(selector)?.addEventListener('input', calculateHarvest);
      $(selector)?.addEventListener('change', calculateHarvest);
    });
    form.addEventListener('submit', (event) => event.preventDefault());
    $('#clearCalculator')?.addEventListener('click', () => {
      if ($('#areaInput')) $('#areaInput').value = '';
      if ($('#yieldInput')) $('#yieldInput').value = '';
      if ($('#priceInput')) $('#priceInput').value = '';
      setText('#yieldResult', '—');
      setText('#revenueResult', '—');
      setText('#calcWarning', 'Đã xóa số liệu tính thử. Nhập lại các giá trị để tính.');
    });
    calculateHarvest();
  }

  function calculateHarvest() {
    const area = Number($('#areaInput')?.value);
    const yieldPerHa = Number($('#yieldInput')?.value);
    const price = Number($('#priceInput')?.value);
    const priceUnit = $('#priceUnit')?.value || 'kg';
    const validArea = Number.isFinite(area) && area > 0;
    const validYield = Number.isFinite(yieldPerHa) && yieldPerHa > 0;
    const production = validArea && validYield ? area * yieldPerHa : NaN;
    setText('#yieldResult', Number.isFinite(production) ? `${formatNumber(production)} tấn` : '—');

    if (Number.isFinite(production) && Number.isFinite(price) && price >= 0) {
      const revenue = production * (priceUnit === 'kg' ? 1000 : 1) * price;
      setText('#revenueResult', formatCurrency(revenue));
      setText('#calcWarning', 'Kết quả là kịch bản giả định từ các giá trị bạn nhập, không phải dự báo thị trường.');
    } else {
      setText('#revenueResult', '—');
      setText('#calcWarning', 'Nhập diện tích, năng suất và giá bán hợp lệ để tính doanh thu giả định.');
    }
  }

  function initializeFeedback() {
    $('#feedbackForm')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const topic = $('#feedbackTopic')?.value || 'Góp ý';
      const message = $('#feedbackMessage')?.value.trim() || '';
      const status = $('#feedbackStatus');
      if (!message) {
        if (status) status.textContent = 'Vui lòng nhập nội dung góp ý.';
        return;
      }
      const feedback = readStorage(STORAGE_KEYS.feedback, []);
      feedback.push({ topic, message, createdAt: new Date().toISOString() });
      if (writeStorage(STORAGE_KEYS.feedback, feedback)) {
        if (status) status.textContent = 'Đã lưu góp ý trên thiết bị này. Biểu mẫu không gửi dữ liệu lên máy chủ.';
        $('#feedbackForm').reset();
      }
    });
  }

  function initializeNavigation() {
    const toggle = $('#menuToggle');
    const nav = $('#mainNav');
    toggle?.addEventListener('click', () => {
      const open = nav?.classList.toggle('open') || false;
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? '×' : '☰';
    });
    $$('#mainNav a').forEach((link) => link.addEventListener('click', () => {
      nav?.classList.remove('open');
      toggle?.setAttribute('aria-expanded', 'false');
      if (toggle) toggle.textContent = '☰';
    }));
  }

  function initializeUtilityTabs() {
    const tabs = $$('.utility-tab');
    tabs.forEach((tab) => tab.addEventListener('click', () => {
      const targetId = tab.dataset.tab;
      tabs.forEach((item) => {
        const active = item === tab;
        item.classList.toggle('active', active);
        item.setAttribute('aria-selected', String(active));
      });
      $$('.utility-panel').forEach((panel) => {
        const active = panel.id === targetId;
        panel.classList.toggle('active', active);
        panel.hidden = !active;
      });
    }));
  }

  document.addEventListener('DOMContentLoaded', () => {
    initializeNavigation();
    initializeUtilityTabs();
    initializeCalculator();
    initializeFeedback();
    loadData();
  });
})();
