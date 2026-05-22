const map = L.map('map', {
    center: [39, -96],
    zoom: 4,
    minZoom: 3,
    maxZoom: 12
});

map.setMaxBounds([
    [24, -130],
    [50, -60]
]);

map.createPane('fillPane');
map.getPane('fillPane').style.zIndex = 200;

map.createPane('pointsPane');
map.getPane('pointsPane').style.zIndex = 700;

map.createPane('borderPane');
map.getPane('borderPane').style.zIndex = 650;

const COLORS = {
    data: "#6CA651",
    default: "#E0E0E0",
    border: "#BDBDBD"
};

let statesWithPoints = new Set();

let fillLayer;
let borderLayer;
let pointsLayer;
let clusterLayer;

const panel = document.getElementById('infoPanel');
const panelContent = document.getElementById('infoContent');
const panelTitle = document.getElementById('infoTitle');
const closeBtn = document.getElementById('closePanel');

closeBtn.onclick = () => {
    panel.classList.add('hidden');
};

function openPanel(title, content) {
    panelTitle.textContent = title;
    panelContent.textContent = content || "Нет информации";
    panel.classList.remove('hidden');
}

function getColor(name) {
    if (statesWithPoints.has(name)) return COLORS.data;
    return COLORS.default;
}

function highlightFeature(e) {
    e.target.setStyle({
        weight: 2,
        color: "#FFFFFF"
    });
}

function resetHighlight(e) {
    borderLayer.resetStyle(e.target);
}

function onEachFeature(feature, layer) {
    layer.on({
        mouseover: highlightFeature,
        mouseout: resetHighlight
    });
}

function createBorderLayer(statesData) {
    return L.geoJSON(statesData, {
        pane: 'borderPane',
        renderer: L.canvas(),
        style: {
            fill: false,
            weight: 1,
            color: COLORS.border
        },
        onEachFeature
    });
}

function createFillLayer(statesData) {
    return L.geoJSON(statesData, {
        pane: 'fillPane',
        style: feature => ({
            fillColor: getColor(feature.properties.NAME),
            fillOpacity: 0.6,
            stroke: false
        })
    });
}

function createPointsLayer(data) {

    const clusterGroup = L.markerClusterGroup({

        zoomToBoundsOnClick: true,

        spiderfyOnMaxZoom: false,

        showCoverageOnHover: false,

        maxClusterRadius: 45,

        disableClusteringAtZoom: 10,

        iconCreateFunction: function(cluster) {

            const count = cluster.getChildCount();

            return L.divIcon({
                html: `<div class="cluster-circle">${count}</div>`,
                className: 'custom-cluster',
                iconSize: [40, 40]
            });
        }
    });

    data.features.forEach(feature => {

        const coords = feature.geometry.coordinates;
        const latlng = [coords[1], coords[0]];

        const rate = feature.properties?.rate;

        const iconName = (rate !== undefined && rate !== null)
            ? `Icons/DataCentre_${rate}.png`
            : `Icons/DataCentre_default.png`;

        const icon = L.icon({
            iconUrl: iconName,
            iconSize: [28, 28],
            iconAnchor: [14, 14]
        });

        const marker = L.marker(latlng, {
            icon,
            riseOnHover: false,
            pane: 'pointsPane'
        });

        marker.on('click', () => {

            const name = feature.properties?.name || "Дата-центр";
            const about = feature.properties?.about;

            openPanel(name, about);
        });

        clusterGroup.addLayer(marker);
    });

    return clusterGroup;
}

function detectStatesWithPoints(pointsData, statesData) {

    statesData.features.forEach(state => {
        const polygon = turf.feature(state.geometry);
        const bbox = turf.bbox(polygon);

        pointsData.features.forEach(point => {
            const [lng, lat] = point.geometry.coordinates;

            if (
                lng >= bbox[0] && lng <= bbox[2] &&
                lat >= bbox[1] && lat <= bbox[3]
            ) {
                const pt = turf.point([lng, lat]);

                if (turf.booleanPointInPolygon(pt, polygon)) {
                    statesWithPoints.add(state.properties.NAME);
                }
            }
        });
    });
}

Promise.all([
    fetch('Data/DataPoints.geojson').then(res => res.json()),
    fetch('us-states.json').then(res => res.json())
])
.then(([pointsData, statesData]) => {

    detectStatesWithPoints(pointsData, statesData);

    borderLayer = createBorderLayer(statesData).addTo(map);
    fillLayer = createFillLayer(statesData).addTo(map);
    pointsLayer = createPointsLayer(pointsData).addTo(map);
    pointsLayer.bringToFront();
})
.catch(err => console.error(err));

const legend = L.control({ position: 'bottomright' });

legend.onAdd = function () {
    const div = L.DomUtil.create('div', 'info legend');

    div.innerHTML = `
        <h3>Условные обозначения</h3>
        <div><span style="background:${COLORS.data}"></span> Штаты с дата-центрами</div>
        <div><span style="background:${COLORS.default}"></span> Остальные штаты</div>
        <div><h4>Дата-центры по общественной реакции</h4></div>
        <div><img src="Icons/DataCentre_1.png" width="16"> Положительное отношение</div>
        <div><img src="Icons/DataCentre_0.5.png" width="16"> Скорее положительное</div>
        <div><img src="Icons/DataCentre_0.png" width="16"> Нейтральное отношение или нет информации</div>
        <div><img src="Icons/DataCentre_-0.5.png" width="16"> Скорее отрицательное</div>
        <div><img src="Icons/DataCentre_-1.png" width="16"> Отрицательное отношение</div>
    `;

    return div;
};

legend.addTo(map);

const scale = L.control.scale({
    position: 'bottomright',
    metric: true,
    imperial: false,
    updateWhenIdle: true
}).addTo(map);

map.whenReady(() => {
    const scaleEl = document.querySelector('.leaflet-control-scale');
    if (scaleEl) {
        scaleEl.classList.add('scale-center');
    }
});

const north = L.control({ position: 'topleft' });

north.onAdd = function () {
    const div = L.DomUtil.create('div', 'north-arrow');

    div.innerHTML = `
        <img src="Icons/north_arrow.png" alt="North arrow">
    `;

    return div;
};

const authorControl = L.control({ position: 'bottomleft' });

authorControl.onAdd = function () {
    const div = L.DomUtil.create('div', 'map-author');

    div.innerHTML = `
        <div><b>Автор:</b> Павлов В.Е.</div>
        <div><b>Группа:</b> РСБО-01-24</div>
        <div><b>Год создания:</b> 2026 г.</div>
        <div><b>Данные за:</b> 2026.02.09</div>
        <div><b>Проекция:</b> WGS 84 / Pseudo-Mercator (EPSG:3857)</div>
    `;

    return div;
};

authorControl.addTo(map);
north.addTo(map);