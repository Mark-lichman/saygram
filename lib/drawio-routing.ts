type Point = { x: number; y: number };
type Rect = { left: number; top: number; right: number; bottom: number };
type Segment = Rect & { horizontal: boolean };
type Shape = Rect;

const clearance = 24;

function segment(a: Point, b: Point): Segment {
  return {
    left: Math.min(a.x, b.x),
    right: Math.max(a.x, b.x),
    top: Math.min(a.y, b.y),
    bottom: Math.max(a.y, b.y),
    horizontal: a.y === b.y,
  };
}

function intersects(a: Rect, b: Rect, gap = 0) {
  return (
    a.left <= b.right + gap &&
    a.right + gap >= b.left &&
    a.top <= b.bottom + gap &&
    a.bottom + gap >= b.top
  );
}

// Try direct elbows, central channels and detours around intervening shapes.
// Score in canvas space so lines across different VPCs share one obstacle map.
function findRoute(
  source: Shape,
  target: Shape,
  obstacles: Rect[],
  used: Segment[],
) {
  const center = (r: Rect) => ({
    x: (r.left + r.right) / 2,
    y: (r.top + r.bottom) / 2,
  });
  const a = center(source);
  const b = center(target);
  const area = segment(a, b);
  const xs = new Set([(a.x + b.x) / 2]);
  const ys = new Set([(a.y + b.y) / 2]);
  for (const r of obstacles) {
    if (!intersects(area, r, clearance)) continue;
    xs.add(r.left - clearance).add(r.right + clearance);
    ys.add(r.top - clearance).add(r.bottom + clearance);
  }
  // Parallel requests (including the return path) need distinct lanes and
  // attachment points, not another copy of the same pair of bends.
  for (const line of used) {
    if (!intersects(area, line, 120)) continue;
    if (line.horizontal) ys.add(line.top - 32).add(line.top + 32);
    else xs.add(line.left - 32).add(line.left + 32);
  }
  function freePort(shape: Shape, vertical: boolean, lane: number) {
    const mid = center(shape);
    const opposite = shape === source ? b : a;
    const farSide = vertical ? mid.x > opposite.x : mid.y > opposite.y;
    for (const offset of [0, 0.25, 0.375, -0.25, -0.375]) {
      const fraction = 0.5 + (farSide ? offset : -offset);
      const point = vertical
        ? { x: shape.left + fraction * (shape.right - shape.left), y: mid.y }
        : { x: mid.x, y: shape.top + fraction * (shape.bottom - shape.top) };
      const stem = segment(
        point,
        vertical ? { x: point.x, y: lane } : { x: lane, y: point.y },
      );
      if (
        !used.some(
          (s) => s.horizontal === stem.horizontal && intersects(s, stem, 3),
        )
      )
        return point;
    }
    return mid;
  }
  let best: Point[] = [];
  let bestCost = Infinity;
  function consider(points: Point[]) {
    const path = points.filter(
      (p, i) => !i || p.x !== points[i - 1].x || p.y !== points[i - 1].y,
    );
    if (path.length < 2) return;
    let cost = 32 * (path.length - 2);
    for (let i = 1; i < path.length; i++) {
      const line = segment(path[i - 1], path[i]);
      cost += line.right - line.left + line.bottom - line.top;
      for (const obstacle of obstacles) {
        if (
          (obstacle === source && i === 1) ||
          (obstacle === target && i === path.length - 1)
        )
          continue;
        if (intersects(line, obstacle, 6)) cost += 100000;
      }
      for (const other of used) {
        if (!intersects(line, other, 4)) continue;
        const sharedEnd = [a, b].some(
          (p) =>
            (p.x === other.left || p.x === other.right) &&
            (p.y === other.top || p.y === other.bottom) &&
            (p.x === line.left || p.x === line.right) &&
            (p.y === line.top || p.y === line.bottom),
        );
        if (line.horizontal === other.horizontal) {
          const overlap = line.horizontal
            ? Math.min(line.right, other.right) -
              Math.max(line.left, other.left)
            : Math.min(line.bottom, other.bottom) -
              Math.max(line.top, other.top);
          if (overlap > 0) cost += 600 + overlap * 3;
        } else if (!sharedEnd) cost += 350;
      }
      if (cost >= bestCost) return;
    }
    bestCost = cost;
    best = path;
  }
  consider([a, { x: b.x, y: a.y }, b]);
  consider([a, { x: a.x, y: b.y }, b]);
  for (const x of xs) {
    if (
      a.y === b.y ||
      (x > source.left - 10 && x < source.right + 10) ||
      (x > target.left - 10 && x < target.right + 10)
    )
      continue;
    const from = freePort(source, false, x);
    const to = freePort(target, false, x);
    consider([from, { x, y: from.y }, { x, y: to.y }, to]);
  }
  for (const y of ys) {
    if (
      a.x === b.x ||
      (y > source.top - 10 && y < source.bottom + 10) ||
      (y > target.top - 10 && y < target.bottom + 10)
    )
      continue;
    const from = freePort(source, true, y);
    const to = freePort(target, true, y);
    consider([from, { x: from.x, y }, { x: to.x, y }, to]);
  }
  for (let i = 1; i < best.length; i++)
    used.push(segment(best[i - 1], best[i]));
  return best;
}

function writePath(
  edge: Element,
  geometry: Element,
  path: Point[],
  origin: Point,
  source: Shape,
  target: Shape,
) {
  const style = (edge.getAttribute("style") ?? "")
    .split(";")
    .filter(
      (part) =>
        part &&
        !/^(edgeStyle|curved|noEdgeStyle|elbow|entry[XY]|exit[XY]|entryD[xy]|exitD[xy]|entryPerimeter|exitPerimeter)=/.test(
          part,
        ),
    );
  style.push("edgeStyle=orthogonalEdgeStyle", "curved=0");
  function port(prefix: string, shape: Shape, center: Point, next: Point) {
    const x =
      next.x === center.x
        ? (center.x - shape.left) / (shape.right - shape.left)
        : Number(next.x > center.x);
    const y =
      next.y === center.y
        ? (center.y - shape.top) / (shape.bottom - shape.top)
        : Number(next.y > center.y);
    style.push(`${prefix}X=${x}`, `${prefix}Y=${y}`);
  }
  port("exit", source, path[0], path[1]);
  port("entry", target, path[path.length - 1], path[path.length - 2]);
  edge.setAttribute("style", style.join(";") + ";");
  geometry
    .querySelectorAll('Array[as="points"]')
    .forEach((array) => array.remove());
  if (path.length === 2) return;
  const points = edge.ownerDocument.createElement("Array");
  points.setAttribute("as", "points");
  for (const point of path.slice(1, -1)) {
    const bend = edge.ownerDocument.createElement("mxPoint");
    bend.setAttribute("x", String(point.x - origin.x));
    bend.setAttribute("y", String(point.y - origin.y));
    points.append(bend);
  }
  geometry.append(points);
}

export function routeLines(
  entries: Map<string, Element>,
  includeManual: boolean,
) {
  const cells = new Map(
    Array.from(entries, ([id, entry]) => [
      id,
      entry.querySelector("mxCell") ?? entry,
    ]),
  );
  const parents = new Set(
    Array.from(cells.values(), (cell) => cell.getAttribute("parent")),
  );
  const shapes = new Map<string, Shape>();
  const obstacles: Rect[] = [];
  const used: Segment[] = [];
  const origin = (id: string | null, depth = 0): Point => {
    const cell = id && cells.get(id);
    if (!cell || !cell.hasAttribute("vertex")) return { x: 0, y: 0 };
    if (depth > 40) throw new Error("Invalid diagram hierarchy");
    const g = cell.querySelector("mxGeometry");
    const parent = origin(cell.getAttribute("parent"), depth + 1);
    return {
      x: parent.x + Number(g?.getAttribute("x") ?? 0),
      y: parent.y + Number(g?.getAttribute("y") ?? 0),
    };
  };
  for (const [id, cell] of cells) {
    const g = cell.querySelector("mxGeometry");
    if (
      !cell.hasAttribute("vertex") ||
      !g ||
      g.getAttribute("relative") === "1"
    )
      continue;
    const { x: left, y: top } = origin(id);
    const right = left + Number(g.getAttribute("width"));
    const bottom = top + Number(g.getAttribute("height"));
    if (!(right > left && bottom > top)) continue;
    const style = cell.getAttribute("style") ?? "";
    const labelHeight = style.includes("verticalLabelPosition=bottom") ? 44 : 0;
    const shape = { left, top, right, bottom };
    shapes.set(id, shape);
    // Connections may cross container borders, but should avoid their headers.
    if (parents.has(id) || style.includes("container=1")) {
      obstacles.push({ left, top, right, bottom: top + 28 });
    } else {
      obstacles.push(shape);
      if (labelHeight) {
        const mid = (left + right) / 2;
        obstacles.push({
          left: mid - 70,
          right: mid + 70,
          top: bottom,
          bottom: bottom + labelHeight,
        });
      }
    }
  }
  const connections = [];
  for (const cell of cells.values()) {
    if (!cell.hasAttribute("edge")) continue;
    const source = shapes.get(cell.getAttribute("source") ?? "");
    const target = shapes.get(cell.getAttribute("target") ?? "");
    const g = cell.querySelector("mxGeometry");
    if (!source || !target || !g || source === target) continue;
    if (
      !includeManual &&
      !cell.hasAttribute("saygramRoute") &&
      g.querySelector('Array[as="points"]')
    )
      continue;
    const distance =
      Math.abs(source.left - target.left) + Math.abs(source.top - target.top);
    connections.push({ cell, g, source, target, distance });
  }
  // Reserve short, local connections before routing long cross-group lines.
  let routed = 0;
  for (const { cell, g, source, target } of connections.sort(
    (a, b) => a.distance - b.distance,
  )) {
    const path = findRoute(source, target, obstacles, used);
    if (path.length < 2) continue;
    writePath(
      cell,
      g,
      path,
      origin(cell.getAttribute("parent")),
      source,
      target,
    );
    cell.setAttribute("saygramRoute", "1");
    routed++;
  }
  return routed;
}
