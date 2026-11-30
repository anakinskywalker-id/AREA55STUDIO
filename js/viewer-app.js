import { PanoViewer } from './pano-viewer.js';

const projectNameEl = document.getElementById('project-name');
const roomSubtitleEl = document.getElementById('room-subtitle');
const floorplanImg = document.getElementById('floorplan-img');
const floorplanPinsEl = document.getElementById('floorplan-pins');
const minimapFloorTabsEl = document.getElementById('minimap-floor-tabs');
const radarConeEl = document.getElementById('radar-cone');
const radarSvgEl = document.getElementById('radar-svg');
const roomStripEl = document.getElementById('room-strip');
const minimapWidget = document.getElementById('minimap-widget');
const vrHud = document.getElementById('vr-overlay-hud');
const toastEl = document.getElementById('toast');
const panoLoaderEl = document.getElementById('pano-loader');
const loaderRoomEl = document.getElementById('loader-room-name');
const loaderBarEl = document.getElementById('loader-bar-fill');
const loaderPctEl = document.getElementById('loader-percent');

let currentProject = null;
let currentRoom = null;
let activeFloorId = null;
let viewer = null;
let uiHidden = false;

function setLoader(visible, roomLabel = '', pct = 0) {
  if (!panoLoaderEl) return;
  if (visible) {
    if (roomLabel) loaderRoomEl.textContent = roomLabel;
    if (pct === null) {
      loaderBarEl.style.width = '65%';
      loaderPctEl.textContent = 'Memuat gambar 360°...';
    } else {
      loaderBarEl.style.width = `${pct}%`;
      loaderPctEl.textContent = `${pct}%`;
    }
    panoLoaderEl.classList.add('active');
  } else {
    loaderBarEl.style.width = '100%';
    loaderPctEl.textContent = '100%';
    setTimeout(() => panoLoaderEl.classList.remove('active'), 180);
  }
}

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 2600);
}

function getRequestedSlug() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('p')) return params.get('p');
  const match = window.location.pathname.match(/\/p\/([^/]+)/);
  if (match && match[1]) return decodeURIComponent(match[1]);
  return null;
}

function resolveAssetUrl(path) {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  return path.replace(/^\/+/, '');
}

function getProjectFloors(proj) {
  if (!proj) return [];
  if (Array.isArray(proj.floors) && proj.floors.length > 0) {
    return proj.floors;
  }
  if (proj.floorplan) {
    return [{ id: 'lantai-1', name: 'Lantai 1', image: proj.floorplan }];
  }
  return [];
}

function getRoomFloorId(room, floors) {
  if (room && room.floorId && floors.some((f) => f.id === room.floorId)) {
    return room.floorId;
  }
  return floors[0] ? floors[0].id : null;
}

function renderFloorTabs() {
  const floors = getProjectFloors(currentProject);
  if (floors.length <= 1) {
    minimapFloorTabsEl.style.display = 'none';
    minimapFloorTabsEl.innerHTML = '';
    return;
  }
  minimapFloorTabsEl.style.display = 'flex';
  minimapFloorTabsEl.innerHTML = '';
  floors.forEach((fl) => {
    const btn = document.createElement('button');
    btn.className = `floor-tab ${fl.id === activeFloorId ? 'active' : ''}`;
    btn.textContent = fl.name;
    btn.addEventListener('click', () => {
      activeFloorId = fl.id;
      renderFloorTabs();
      renderFloorplanPins();
    });
    minimapFloorTabsEl.appendChild(btn);
  });
}

function renderFloorplanPins() {
  if (!currentProject) return;
  const floors = getProjectFloors(currentProject);
  if (!floors.length) {
    minimapWidget.style.display = 'none';
    return;
  }
  minimapWidget.style.display = 'block';

  const activeFloor = floors.find((f) => f.id === activeFloorId) || floors[0];
  activeFloorId = activeFloor.id;
  if (activeFloor.image) {
    floorplanImg.src = resolveAssetUrl(activeFloor.image);
  }

  const rooms = currentProject.rooms || [];
  floorplanPinsEl.innerHTML = '';

  rooms.forEach((room) => {
    const roomFloorId = getRoomFloorId(room, floors);
    if (roomFloorId !== activeFloorId) return;
    if (typeof room.pinX !== 'number' || typeof room.pinY !== 'number') return;
    const pin = document.createElement('button');
    const isActive = currentRoom && currentRoom.id === room.id;
    pin.className = `floorplan-pin ${room.category || 'interior'} ${isActive ? 'active' : ''}`;
    pin.style.left = `${room.pinX}%`;
    pin.style.top = `${room.pinY}%`;
    pin.title = room.name;
    pin.innerHTML = `<span class="floorplan-pin-tooltip">${room.name}</span>`;
    pin.addEventListener('click', () => selectRoom(room.id));
    floorplanPinsEl.appendChild(pin);
  });

  const currentFloorId = getRoomFloorId(currentRoom, floors);
  if (
    currentRoom &&
    currentFloorId === activeFloorId &&
    typeof currentRoom.pinX === 'number' &&
    typeof currentRoom.pinY === 'number'
  ) {
    radarConeEl.style.display = 'block';
    radarConeEl.style.left = `${currentRoom.pinX}%`;
    radarConeEl.style.top = `${currentRoom.pinY}%`;
  } else {
    radarConeEl.style.display = 'none';
  }
}

function renderRoomStrip() {
  if (!currentProject) return;
  const rooms = currentProject.rooms || [];
  roomStripEl.innerHTML = '';

  rooms.forEach((room, idx) => {
    const btn = document.createElement('button');
    const isActive = currentRoom && currentRoom.id === room.id;
    const numStr = String(idx + 1).padStart(2, '0');
    btn.className = `room-thumb-card ${isActive ? 'active' : ''}`;
    btn.innerHTML = `
      <img class="room-thumb-img" src="${resolveAssetUrl(room.panorama)}" alt="${room.name}" loading="lazy" />
      <div class="room-thumb-meta">
        <span class="room-thumb-num">${numStr}</span>
        <span class="room-thumb-name">${room.name}</span>
      </div>
    `;
    btn.addEventListener('click', () => selectRoom(room.id));
    roomStripEl.appendChild(btn);
  });
}

async function selectRoom(roomId) {
  if (!currentProject) return;
  const room = (currentProject.rooms || []).find((r) => r.id === roomId);
  if (!room) return;
  currentRoom = room;

  const floors = getProjectFloors(currentProject);
  const roomFloorId = getRoomFloorId(room, floors);
  activeFloorId = roomFloorId;
  const floorObj = floors.find((f) => f.id === roomFloorId);

  const locPart = currentProject.location ? `${currentProject.location} • ` : '';
  const floorLabel = floors.length > 1 && floorObj ? `${floorObj.name} • ` : '';
  roomSubtitleEl.textContent = `${locPart}${floorLabel}${room.name}`;
  document.title = `${room.name} — ${currentProject.name}`;

  renderFloorTabs();
  renderFloorplanPins();
  renderRoomStrip();

  setLoader(true, `Memuat ${room.name}...`, 0);
  try {
    await viewer.loadPanorama(
      resolveAssetUrl(room.panorama),
      room.initialYaw || 0,
      room.hotspots || [],
      (pct) => setLoader(true, `Memuat ${room.name}...`, pct)
    );
  } catch (err) {
    showToast('Gagal memuat foto 360° ruangan ini.');
  } finally {
    setLoader(false);
  }
}

function bindControls() {
  const btnAuto = document.getElementById('btn-autorotate');
  const btnGyro = document.getElementById('btn-gyro');
  const btnVr = document.getElementById('btn-vr');
  const btnExitVr = document.getElementById('btn-exit-vr');
  const btnShare = document.getElementById('btn-share');
  const btnFullscreen = document.getElementById('btn-fullscreen');
  const btnExpand = document.getElementById('btn-minimap-expand');
  const btnToggle = document.getElementById('btn-minimap-toggle');
  const btnToggleUi = document.getElementById('btn-toggle-ui');
  const btnRestoreUi = document.getElementById('btn-restore-ui');

  const setUiHidden = (hide) => {
    uiHidden = hide;
    document.getElementById('viewer-topbar').style.display = hide ? 'none' : 'flex';
    document.getElementById('viewer-bottombar').style.display = hide ? 'none' : 'flex';
    minimapWidget.style.display = hide ? 'none' : 'block';
    btnRestoreUi.style.display = hide ? 'grid' : 'none';
  };

  btnToggleUi.addEventListener('click', () => setUiHidden(true));
  btnRestoreUi.addEventListener('click', () => setUiHidden(false));

  btnAuto.addEventListener('click', () => {
    const next = !viewer.autoRotate;
    viewer.setAutoRotate(next);
    btnAuto.classList.toggle('active', next);
  });

  btnGyro.addEventListener('click', async () => {
    const next = !viewer.gyroEnabled;
    try {
      await viewer.setGyroEnabled(next);
      btnGyro.classList.toggle('active', next);
      showToast(next ? 'Sensor Gyroscope aktif' : 'Sensor Gyroscope dimatikan');
    } catch (err) {
      showToast(err.message || 'Perangkat tidak mendukung Gyroscope');
    }
  });

  const toggleVr = (enable) => {
    viewer.setStereoMode(enable);
    vrHud.classList.toggle('active', enable);
    document.getElementById('viewer-topbar').style.display = enable ? 'none' : 'flex';
    document.getElementById('viewer-bottombar').style.display = enable ? 'none' : 'flex';
    minimapWidget.style.display = enable ? 'none' : 'block';
    if (enable && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  btnVr.addEventListener('click', () => toggleVr(true));
  btnExitVr.addEventListener('click', () => toggleVr(false));

  btnShare.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('Link tur 360° berhasil disalin!');
    } catch {
      showToast(window.location.href);
    }
  });

  btnFullscreen.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  });

  btnExpand.addEventListener('click', () => {
    minimapWidget.classList.toggle('expanded');
  });

  btnToggle.addEventListener('click', () => {
    const collapsed = minimapWidget.classList.toggle('collapsed');
    btnToggle.textContent = collapsed ? '⌃' : '⌄';
  });
}

async function init() {
  const container = document.getElementById('pano-canvas-container');
  const hotspotsLayer = document.getElementById('hotspots-layer');

  viewer = new PanoViewer(container, hotspotsLayer, {
    onHotspotClick: (hs) => {
      if (hs.targetRoomId) {
        selectRoom(hs.targetRoomId);
      }
    },
    onYawChange: (yawDeg) => {
      if (!currentRoom) return;
      const offset = Number(currentRoom.northOffset || 0);
      const angle = yawDeg + offset;
      radarSvgEl.style.transform = `rotate(${angle}deg)`;
    },
  });

  bindControls();

  try {
    const res = await fetch('data/projects.json?t=' + Date.now());
    const data = await res.json();
    const projects = data.projects || [];
    const slug = getRequestedSlug();

    currentProject =
      projects.find((p) => p.slug === slug || p.id === slug) || projects[0];

    if (!currentProject) {
      projectNameEl.textContent = 'Projek tidak ditemukan';
      return;
    }

    projectNameEl.textContent = currentProject.name;
    const floors = getProjectFloors(currentProject);
    if (!floors.length) {
      minimapWidget.style.display = 'none';
    } else {
      activeFloorId = floors[0].id;
    }

    const startRoomId =
      currentProject.defaultRoomId ||
      (currentProject.rooms && currentProject.rooms[0] && currentProject.rooms[0].id);

    if (startRoomId) {
      await selectRoom(startRoomId);
    }
  } catch (err) {
    projectNameEl.textContent = 'Gagal memuat data projek';
    showToast(err.message);
  }
}

init();
