(function (root) {
  'use strict';
  var engine = new root.ELK(), cache = new Map();
  function spline(section) {
    var points = (section.bendPoints || []).concat([section.endPoint]);
    var path = 'M' + section.startPoint.x + ' ' + section.startPoint.y;
    // ELK's spline sections contain consecutive cubic control-point triples.
    if (points.length % 3) throw new Error('Invalid ELK spline section');
    for (var i = 0; i < points.length; i += 3) {
      path += ' C' + points.slice(i, i + 3).map(function (p) { return p.x + ' ' + p.y; }).join(' ');
    }
    return path;
  }
  function request(nodes, edges, width, height, gapX, gapY) {
    var key = JSON.stringify([nodes.map(function (n) { return n.id; }), edges.map(function (e) { return [e.from, e.to]; }), width, height, gapX, gapY]);
    if (cache.has(key)) return cache.get(key);
    var entry = { key: key, result: null };
    cache.set(key, entry);
    entry.promise = engine.layout({
      id: 'workflow',
      layoutOptions: {
        'elk.algorithm': 'layered', 'elk.direction': 'RIGHT',
        'elk.edgeRouting': 'SPLINES',
        'elk.layered.edgeRouting.splines.mode': 'CONSERVATIVE',
        'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
        'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
        'elk.layered.mergeEdges': 'false',
        'elk.layered.spacing.nodeNodeBetweenLayers': String(gapX),
        'elk.spacing.nodeNode': String(gapY),
        'elk.spacing.edgeNode': '16', 'elk.spacing.edgeEdge': '12',
        'elk.padding': '[top=32,left=26,bottom=32,right=26]',
        'elk.randomSeed': '1', 'elk.layered.thoroughness': '20'
      },
      children: nodes.map(function (n) {
        return { id: n.id, width: width, height: height,
          layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
          ports: [{ id: n.id + ':in', x: 0, y: height / 2, width: 0, height: 0, layoutOptions: { 'elk.port.side': 'WEST' } },
            { id: n.id + ':out', x: width, y: height / 2, width: 0, height: 0, layoutOptions: { 'elk.port.side': 'EAST' } }]
        };
      }),
      edges: edges.map(function (e) { return { id: e.from + '|' + e.to, sources: [e.from + ':out'], targets: [e.to + ':in'] }; })
    }).then(function (graph) {
      var result = { positions: {}, paths: {}, width: Math.max(760, graph.width), height: Math.max(420, graph.height) };
      graph.children.forEach(function (n) { result.positions[n.id] = { x: n.x, y: n.y }; });
      graph.edges.forEach(function (e) { result.paths[e.id] = (e.sections || []).map(spline).join(' '); });
      entry.result = result;
      return result;
    }).catch(function (error) {
      console.warn('Workflow layout fallback:', error);
      return null;
    });
    return entry;
  }
  root.WorkflowLayout = { request: request };
})(window);
