(function () {
  var fmt = function (n) { return (Math.abs(n - Math.round(n)) < 1e-6 ? Math.round(n) : +n.toFixed(1)).toLocaleString('en-US'); };
  document.querySelectorAll('.tape').forEach(function (el) {
    var from = +el.dataset.from, to = +el.dataset.to;
    var major = +el.dataset.major;
    var mid = el.dataset.mid ? +el.dataset.mid : major / 2;
    var minor = el.dataset.minor ? +el.dataset.minor : major / 10;
    var unit = el.dataset.unit == null ? 'm' : el.dataset.unit;
    var scale = el.dataset.scale ? +el.dataset.scale : 1;
    var special = el.dataset.special ? JSON.parse(el.dataset.special) : {};
    var H = el.clientHeight, W = el.clientWidth;
    var k = H / (to - from);
    var y = function (v) { return H - (v - from) * k; };
    var isMul = function (v, step) { var r = v / step; return Math.abs(r - Math.round(r)) < 1e-6; };
    var out = [];
    var labels = [];
    if (from < 0) {
      out.push('<rect class="end" x="0" y="' + y(0).toFixed(1) + '" width="' + W + '" height="' + (H - y(0)).toFixed(1) + '"/>');
      out.push('<line class="tick" x1="0" x2="' + W + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '" stroke-width="5"/>');
    }
    var first = Math.max(0, Math.ceil(from / minor - 1e-9)), last = Math.floor(to / minor + 1e-9);
    for (var n = first; n <= last; n++) {
      var v = n * minor;
      var yy = y(v);
      var len = 26, sw = 3, kind = 'minor';
      if (isMul(v, major)) { len = 64; sw = 4; kind = 'major'; }
      else if (isMul(v, mid)) { len = 42; sw = 3; kind = 'mid'; }
      out.push('<line class="tick ' + kind + '" x1="0" x2="' + len + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) + '" stroke-width="' + sw + '"/>');
      if (kind === 'major' && v > 0 && yy > 34 && yy < H - 34) {
        var key = String(+v.toFixed(6));
        var text = special[key] != null
          ? special[key]
          : fmt(v * scale) + (unit && !labels.length ? '<tspan class="unit"> ' + unit + '</tspan>' : '');
        labels.push({ y: yy, text: text, wide: fmt(v * scale).length > 3 });
      }
    }
    if (el.dataset.last && labels.length) { var l = labels[labels.length - 1]; l.text = el.dataset.last; l.last = true; }
    labels.forEach(function (l) {
      out.push('<text class="num' + (l.wide ? ' wide' : '') + (l.last ? ' last' : '') + '" x="76" y="' + l.y.toFixed(1) + '">' + l.text + '</text>');
    });
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.innerHTML = out.join('');
    el.append(svg);

    var top = el.offsetTop;
    document.querySelectorAll('[data-at]').forEach(function (node) {
      node.style.top = (top + y(+node.dataset.at)).toFixed(1) + 'px';
    });
    document.querySelectorAll('.bldg[data-h]').forEach(function (node) {
      var h = +node.dataset.h * k, w = +node.dataset.w * k;
      node.style.height = h.toFixed(1) + 'px';
      node.style.width = w.toFixed(1) + 'px';
      node.style.top = (top + y(0) - h).toFixed(1) + 'px';
    });
    document.querySelectorAll('.ground').forEach(function (node) {
      node.style.top = (top + y(0)).toFixed(1) + 'px';
    });
  });
})();
