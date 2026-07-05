// Remember Me Moving — Long Distance Calculator
// Uses OpenStreetMap (Leaflet) for the map, Nominatim for geocoding,
// and OSRM for driving distance. No API key required.

(function () {
    'use strict';

    var GEOCODE_URL = 'https://nominatim.openstreetmap.org/search';
    var ROUTE_URL = 'https://router.project-osrm.org/route/v1/driving/';

    // Pricing model — ballpark estimate only, refined by the real quote form.
    var DISPATCH_FEE = 150;
    var PER_KM_RATE = 2.60;
    var HOME_BASE_COST = {
        studio: 350,
        '1br': 550,
        '2br': 850,
        '3br': 1250,
        '4br': 1750,
        office: 950
    };

    var map, fromMarker, toMarker, routeLine;
    var fromCoords = null;
    var toCoords = null;
    var activeSuggestBox = null;

    function initMap() {
        var mapEl = document.getElementById('calcMap');
        if (!mapEl || typeof L === 'undefined') return;

        map = L.map('calcMap', {
            zoomControl: true,
            scrollWheelZoom: false
        }).setView([45.35, -75.75], 6);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 18,
            attribution: '&copy; OpenStreetMap contributors'
        }).addTo(map);

        document.getElementById('calcMapPlaceholder').style.display = 'none';
    }

    function debounce(fn, wait) {
        var t;
        return function () {
            var args = arguments;
            clearTimeout(t);
            t = setTimeout(function () { fn.apply(null, args); }, wait);
        };
    }

    function setupAutocomplete(inputId, boxId, onPick) {
        var input = document.getElementById(inputId);
        var box = document.getElementById(boxId);
        if (!input || !box) return;

        var lastResults = [];

        var doSearch = debounce(function (q) {
            if (q.length < 3) {
                box.classList.remove('show');
                return;
            }
            var url = GEOCODE_URL + '?format=json&addressdetails=0&limit=5&countrycodes=ca&q=' + encodeURIComponent(q);
            fetch(url, { headers: { 'Accept-Language': 'en' } })
                .then(function (r) { return r.json(); })
                .then(function (data) {
                    lastResults = data || [];
                    renderSuggestions();
                })
                .catch(function () {
                    box.classList.remove('show');
                });
        }, 400);

        function renderSuggestions() {
            box.innerHTML = '';
            if (!lastResults.length) {
                box.classList.remove('show');
                return;
            }
            lastResults.forEach(function (place) {
                var item = document.createElement('div');
                item.className = 'calc-suggestion';
                item.textContent = place.display_name;
                item.addEventListener('click', function () {
                    input.value = place.display_name;
                    box.classList.remove('show');
                    onPick({ lat: parseFloat(place.lat), lon: parseFloat(place.lon), label: place.display_name });
                });
                box.appendChild(item);
            });
            box.classList.add('show');
            activeSuggestBox = box;
        }

        input.addEventListener('input', function () {
            onPick(null); // clear any previously selected coords when user edits text
            doSearch(input.value.trim());
        });

        input.addEventListener('focus', function () {
            if (lastResults.length) box.classList.add('show');
        });

        document.addEventListener('click', function (e) {
            if (!box.contains(e.target) && e.target !== input) {
                box.classList.remove('show');
            }
        });
    }

    function geocodeFallback(query) {
        var url = GEOCODE_URL + '?format=json&addressdetails=0&limit=1&countrycodes=ca&q=' + encodeURIComponent(query);
        return fetch(url, { headers: { 'Accept-Language': 'en' } })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data || !data.length) return null;
                return { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon), label: data[0].display_name };
            });
    }

    function showError(msg) {
        var errBox = document.getElementById('calcError');
        if (!errBox) return;
        errBox.textContent = msg;
        errBox.classList.add('show');
    }

    function clearError() {
        var errBox = document.getElementById('calcError');
        if (errBox) errBox.classList.remove('show');
    }

    function drawRoute(from, to, geometry) {
        if (!map) return;

        if (fromMarker) map.removeLayer(fromMarker);
        if (toMarker) map.removeLayer(toMarker);
        if (routeLine) map.removeLayer(routeLine);

        var goldIcon = L.divIcon({
            className: 'calc-pin',
            html: '<div style="width:16px;height:16px;border-radius:50%;background:#f5a623;border:3px solid #121214;"></div>',
            iconSize: [16, 16],
            iconAnchor: [8, 8]
        });

        fromMarker = L.marker([from.lat, from.lon], { icon: goldIcon }).addTo(map).bindPopup('From: ' + from.label);
        toMarker = L.marker([to.lat, to.lon], { icon: goldIcon }).addTo(map).bindPopup('To: ' + to.label);

        if (geometry) {
            var latlngs = geometry.coordinates.map(function (c) { return [c[1], c[0]]; });
            routeLine = L.polyline(latlngs, { color: '#121214', weight: 4, opacity: 0.85 }).addTo(map);
            map.fitBounds(routeLine.getBounds(), { padding: [30, 30] });
        } else {
            var bounds = L.latLngBounds([[from.lat, from.lon], [to.lat, to.lon]]);
            map.fitBounds(bounds, { padding: [40, 40] });
        }
    }

    function formatCurrency(n) {
        return '$' + Math.round(n / 10) * 10 + ' CAD';
    }

    function calculate() {
        clearError();

        var fromInput = document.getElementById('calcFrom').value.trim();
        var toInput = document.getElementById('calcTo').value.trim();
        var homeSize = document.getElementById('calcHomeSize').value;

        if (!fromInput || !toInput) {
            showError('Please enter both a "moving from" and "moving to" location.');
            return;
        }
        if (!homeSize) {
            showError('Please select your home size for a more accurate estimate.');
            return;
        }

        var btn = document.getElementById('calcSubmit');
        btn.classList.add('loading');

        var fromPromise = fromCoords ? Promise.resolve(fromCoords) : geocodeFallback(fromInput);
        var toPromise = toCoords ? Promise.resolve(toCoords) : geocodeFallback(toInput);

        Promise.all([fromPromise, toPromise])
            .then(function (results) {
                var from = results[0];
                var to = results[1];
                if (!from || !to) {
                    throw new Error('LOCATION_NOT_FOUND');
                }
                fromCoords = from;
                toCoords = to;

                var routeUrl = ROUTE_URL + from.lon + ',' + from.lat + ';' + to.lon + ',' + to.lat + '?overview=full&geometries=geojson';
                return fetch(routeUrl)
                    .then(function (r) { return r.json(); })
                    .then(function (routeData) {
                        var distanceKm;
                        var geometry = null;
                        if (routeData && routeData.routes && routeData.routes.length) {
                            distanceKm = routeData.routes[0].distance / 1000;
                            geometry = routeData.routes[0].geometry;
                        } else {
                            // Fallback: straight-line (haversine) if routing service is unavailable
                            distanceKm = haversine(from.lat, from.lon, to.lat, to.lon) * 1.18; // road-distance fudge factor
                        }
                        renderResults(distanceKm, homeSize);
                        drawRoute(from, to, geometry);
                    });
            })
            .catch(function (err) {
                if (err && err.message === 'LOCATION_NOT_FOUND') {
                    showError('We couldn\'t find one of those locations. Try adding a city and province, e.g. "Ottawa, ON".');
                } else {
                    showError('Something went wrong reaching the mapping service. Please try again, or call us at (613) 262-8651 for a manual quote.');
                }
            })
            .finally(function () {
                btn.classList.remove('loading');
            });
    }

    function haversine(lat1, lon1, lat2, lon2) {
        var R = 6371;
        var dLat = (lat2 - lat1) * Math.PI / 180;
        var dLon = (lon2 - lon1) * Math.PI / 180;
        var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    function renderResults(distanceKm, homeSize) {
        var homeBase = HOME_BASE_COST[homeSize] || 850;
        var transport = distanceKm * PER_KM_RATE;
        var subtotal = DISPATCH_FEE + transport + homeBase;
        var low = subtotal * 0.9;
        var high = subtotal * 1.2;

        var resultsPanel = document.getElementById('calcResultsPanel');
        resultsPanel.style.display = 'flex';

        document.getElementById('calcDistanceNum').textContent = Math.round(distanceKm).toLocaleString() + ' km';

        var hours = distanceKm / 90; // rough average incl. stops
        var days = Math.max(1, Math.ceil(hours / 9));
        document.getElementById('calcTimeNum').textContent = days === 1 ? '~1 day' : '~' + days + ' days';

        document.getElementById('calcHomeSizeLabel').textContent = document.getElementById('calcHomeSize').selectedOptions[0].text;

        document.getElementById('calcPriceRange').textContent = formatCurrency(low) + ' – ' + formatCurrency(high);
    }

    document.addEventListener('DOMContentLoaded', function () {
        if (!document.getElementById('calcForm')) return;

        initMap();

        setupAutocomplete('calcFrom', 'calcFromSuggestions', function (picked) { fromCoords = picked; });
        setupAutocomplete('calcTo', 'calcToSuggestions', function (picked) { toCoords = picked; });

        document.getElementById('calcSwap').addEventListener('click', function () {
            var fromInput = document.getElementById('calcFrom');
            var toInput = document.getElementById('calcTo');
            var tmpVal = fromInput.value;
            fromInput.value = toInput.value;
            toInput.value = tmpVal;
            var tmpCoords = fromCoords;
            fromCoords = toCoords;
            toCoords = tmpCoords;
        });

        document.getElementById('calcForm').addEventListener('submit', function (e) {
            e.preventDefault();
            calculate();
        });
    });
})();
