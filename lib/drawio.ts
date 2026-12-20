import { inflateSync, strFromU8 } from "fflate";
import { routeLines } from "@/lib/drawio-routing";

const services = {
  "#ED7100": [
    "ec2",
    "lambda",
    "ecs",
    "eks",
    "fargate",
    "elastic_beanstalk",
    "ecr",
  ],
  "#8C4FFF": [
    "cloudfront",
    "route_53",
    "api_gateway",
    "elastic_load_balancing",
    "transit_gateway",
    "direct_connect",
    "vpc_privatelink",
    "kinesis",
    "redshift",
    "athena",
    "glue",
  ],
  "#C925D1": ["rds", "aurora", "dynamodb", "elasticache"],
  "#7AA116": ["s3", "elastic_file_system", "elastic_block_store", "backup"],
  "#DD344C": [
    "waf",
    "identity_and_access_management",
    "cognito",
    "key_management_service",
    "secrets_manager",
  ],
  "#01A88D": ["bedrock", "sagemaker"],
  "#E7157B": [
    "cloudwatch",
    "cloudtrail",
    "cloudformation",
    "eventbridge",
    "sqs",
    "sns",
    "step_functions",
  ],
};

const colors = new Map(
  Object.entries(services).flatMap(([color, names]) =>
    names.map((name) => [name, color] as const),
  ),
);
const groups = {
  aws: ["aws_cloud", "#232F3E", "none"],
  region: ["region", "#147EBA", "none"],
  vpc: ["vpc2", "#8C4FFF", "none"],
  az: ["", "#147EBA", "none"],
  public_subnet: ["security_group", "#7AA116", "#F2F6E8"],
  private_subnet: ["security_group", "#00A4A6", "#E6F6F7"],
  group: ["", "#64748B", "none"],
};
const resources = [
  "internet_gateway",
  "nat_gateway",
  "application_load_balancer",
  "network_load_balancer",
  "users",
];
export const kinds = [
  ...Object.keys(groups),
  ...colors.keys(),
  ...resources,
  "box",
  "decision",
  "database",
];

export const blankDrawing =
  '<mxfile><diagram id="architecture" name="Architecture"><mxGraphModel page="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel></diagram></mxfile>';

function style(kind: string) {
  const base = "html=0;whiteSpace=wrap;fontSize=13;";
  if (Object.hasOwn(groups, kind)) {
    const [icon, stroke, fill] = groups[kind as keyof typeof groups];
    return (
      base +
      (icon
        ? `shape=mxgraph.aws4.group;grIcon=mxgraph.aws4.group_${icon};`
        : "") +
      `container=1;collapsible=0;verticalAlign=top;align=left;spacingLeft=${icon ? 32 : 8};spacingTop=6;fontStyle=1;strokeColor=${stroke};fillColor=${fill};dashed=${kind === "region" || kind === "az" ? 1 : 0};`
    );
  }
  const icon =
    "verticalLabelPosition=bottom;verticalAlign=top;align=center;labelWidth=140;spacingTop=5;portConstraint=eastwest;";
  if (colors.has(kind)) {
    return (
      base +
      icon +
      `shape=mxgraph.aws4.resourceIcon;resIcon=mxgraph.aws4.${kind};fillColor=${colors.get(kind)};strokeColor=#ffffff;`
    );
  }
  if (resources.includes(kind)) {
    return (
      base +
      icon +
      `shape=mxgraph.aws4.${kind};fillColor=#8C4FFF;strokeColor=none;`
    );
  }
  return (
    base +
    (kind === "decision"
      ? "shape=rhombus;"
      : kind === "database"
        ? "shape=cylinder3;"
        : "rounded=1;")
  );
}

function parse(xml: string) {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("Invalid draw.io XML");
  return doc;
}

// The editor can autosave deflated pages. Keep other pages and metadata intact.
function openDrawing(xml: string) {
  const doc = parse(xml || blankDrawing);
  const page = doc.querySelector("diagram");
  if (page && !page.firstElementChild && page.textContent?.trim()) {
    const bytes = Uint8Array.from(atob(page.textContent.trim()), (c) =>
      c.charCodeAt(0),
    );
    const decoded = decodeURIComponent(strFromU8(inflateSync(bytes)));
    page.replaceChildren(parse(decoded).documentElement);
    doc.documentElement.removeAttribute("compressed");
  }
  const root = (page ?? doc).querySelector("mxGraphModel > root");
  if (!root) throw new Error("Expected a draw.io graph");
  const cells = new Map(Array.from(root.children, (c) => [c.id, c]));
  return { doc, root, cells };
}

function cellKind(cell: Element) {
  const kind = cell.getAttribute("kind");
  if (kind) return kind;
  // Shapes dragged from the editor palette only have a native draw.io style.
  const style = cell.getAttribute("style") ?? "";
  const icon = style.match(/(?:resIcon|shape)=mxgraph\.aws4\.(\w+)/)?.[1];
  if (icon && (colors.has(icon) || resources.includes(icon))) return icon;
  const group = style.match(/grIcon=mxgraph\.aws4\.group_(\w+)/)?.[1];
  if (group === "security_group")
    return /fillColor=#F2F6E8/i.test(style)
      ? "public_subnet"
      : "private_subnet";
  if (group)
    return (
      Object.keys(groups).find(
        (key) => groups[key as keyof typeof groups][0] === group,
      ) ?? "group"
    );
  if (style.includes("container=1") || style.startsWith("group;"))
    return "group";
  return cell.hasAttribute("vertex") ? "box" : undefined;
}

function describe({ cells }: ReturnType<typeof openDrawing>) {
  return Array.from(cells.values()).flatMap((c) => {
    const cell = c.querySelector("mxCell") ?? c;
    if (!cell.hasAttribute("vertex") && !cell.hasAttribute("edge")) return [];
    const g = cell.hasAttribute("vertex") && cell.querySelector("mxGeometry");
    return [
      {
        id: c.id,
        ...(g && {
          x: Number(g.getAttribute("x")),
          y: Number(g.getAttribute("y")),
          width: Number(g.getAttribute("width")),
          height: Number(g.getAttribute("height")),
        }),
        label: c.getAttribute("label") ?? cell.getAttribute("value") ?? "",
        kind: cellKind(cell),
        parent: cell.getAttribute("parent"),
        source: cell.getAttribute("source") ?? undefined,
        target: cell.getAttribute("target") ?? undefined,
      },
    ];
  });
}

export function drawingContext(xml: string) {
  try {
    return describe(openDrawing(xml));
  } catch {
    return null;
  }
}

type NodeEdit = { id: string; label: string; kind: string; parent: string };
type EdgeEdit = { id: string; label: string; source: string; target: string };
type Position = { id: string; x: number; y: number };
type Edit = {
  layout?: "resolve" | "reflow" | "routes";
  positions?: Position[];
  nodes: NodeEdit[];
  edges: EdgeEdit[];
  remove: string[];
  reset: boolean;
};

type Bounds = { left: number; top: number; right: number; bottom: number };
const GAP = 28;

// Move monotonically right or down, past the nearest blocking sibling.
function separate(box: Bounds, placed: Bounds[]) {
  const origin = { ...box };
  for (;;) {
    const obstacle = placed.find(
      (other) =>
        box.left < other.right + GAP &&
        box.right + GAP > other.left &&
        box.top < other.bottom + GAP &&
        box.bottom + GAP > other.top,
    );
    if (!obstacle) return;
    const dx = obstacle.right + GAP - box.left;
    const dy = obstacle.bottom + GAP - box.top;
    if (box.left + dx - origin.left <= box.top + dy - origin.top) {
      box.left += dx;
      box.right += dx;
    } else {
      box.top += dy;
      box.bottom += dy;
    }
  }
}

type Layout = {
  positions: Map<string, Position>;
  fresh: Set<string>;
  reflow: boolean;
};

// Pack siblings independently, growing nested AWS boundaries before placing
// them in their own parent. A group and its contents never collide.
function arrange(
  cells: Map<string, Element>,
  parent: string,
  layout: Layout,
  depth = 0,
) {
  if (depth > 20) throw new Error("Too many levels of nesting");
  const start = depth ? 48 : 30;
  type Item = {
    id: string;
    g: Element;
    kind: string;
    w: number;
    h: number;
    icon: boolean;
  };
  const columns: Item[][] = [];
  for (const [id, entry] of cells) {
    const cell = entry.querySelector("mxCell") ?? entry;
    if (cell.getAttribute("parent") !== parent || !cell.hasAttribute("vertex"))
      continue;
    const g = cell.querySelector("mxGeometry");
    if (!g || g.getAttribute("relative") === "1") continue;
    const kind = cellKind(cell) ?? "box";
    if (Object.hasOwn(groups, kind)) {
      const size = arrange(cells, id, layout, depth + 1);
      g.setAttribute(
        "width",
        String(
          layout.reflow
            ? size.width
            : Math.max(Number(g.getAttribute("width")), size.width),
        ),
      );
      g.setAttribute(
        "height",
        String(
          layout.reflow
            ? size.height
            : Math.max(Number(g.getAttribute("height")), size.height),
        ),
      );
    }
    const icon = colors.has(kind) || resources.includes(kind);
    const w = Number(g.getAttribute("width"));
    const label =
      entry.getAttribute("label") ?? cell.getAttribute("value") ?? "";
    const lines = label
      .split("\n")
      .reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 17)), 0);
    const h =
      Number(g.getAttribute("height")) +
      (icon ? Math.max(44, 10 + lines * 18) : 0);
    // Stack parallel failure domains so traffic flows across, not through, AZs.
    const zones =
      kind === "az" && columns.find((column) => column[0].kind === "az");
    const item = { id, g, kind, w, h, icon };
    if (zones) zones.push(item);
    else columns.push([item]);
  }
  const heights = columns.map((column) =>
    column.reduce((sum, item) => sum + item.h + 36, -36),
  );
  const tallest = Math.max(0, ...heights);
  let cursor = start;
  const candidates = [];
  for (const [index, column] of columns.entries()) {
    let top = start + Math.round((tallest - heights[index]) / 2);
    const left = cursor;
    for (const { id, g, w, h, icon } of column) {
      const move = layout.positions.get(id);
      if (move) layout.positions.delete(id);
      const fresh = layout.reflow || layout.fresh.has(id);
      const x = move?.x ?? (fresh ? left : Number(g.getAttribute("x")));
      const y = move?.y ?? (fresh ? top : Number(g.getAttribute("y")));
      const pad = icon ? Math.max(0, (140 - w) / 2) : 0;
      candidates.push({
        g,
        x,
        y,
        w,
        h,
        pad,
        priority: move ? 0 : fresh ? 2 : 1,
      });
      top = y + h + 36;
      cursor = Math.max(cursor, x + w + (icon ? 110 : 64));
    }
  }
  const placed: Bounds[] = [];
  let width = 200;
  let height = 140;
  for (const { g, x, y, w, h, pad } of candidates.sort(
    (a, b) => a.priority - b.priority,
  )) {
    const left = depth ? Math.max(8, x - pad) : x - pad;
    const top = depth ? Math.max(start, y) : y;
    const box = { left, top, right: left + w + 2 * pad, bottom: top + h };
    separate(box, placed);
    placed.push(box);
    g.setAttribute("x", String(box.left + pad));
    g.setAttribute("y", String(box.top));
    width = Math.max(width, box.right + Math.max(8, 48 - pad));
    height = Math.max(height, box.bottom + 32);
  }
  return { width, height };
}

export function editDrawing(xml: string, edit: Edit) {
  const { nodes, edges, remove, reset } = edit;
  if (
    typeof reset !== "boolean" ||
    ![nodes, edges, remove].every(Array.isArray)
  ) {
    throw new Error("Provide reset, nodes, edges and remove");
  }
  const drawing = openDrawing(reset ? blankDrawing : xml);
  const { doc, root, cells } = drawing;
  const removed = new Set(remove);
  for (const id of removed) {
    const cell = cells.get(id);
    if (!cell || !(cell.hasAttribute("vertex") || cell.hasAttribute("edge"))) {
      throw new Error(`Unknown or protected cell: ${id}`);
    }
    for (const child of cells.values()) {
      if (
        ["parent", "source", "target"].some(
          (key) => child.getAttribute(key) === id,
        )
      ) {
        removed.add(child.id);
      }
    }
    cell.remove();
    cells.delete(id);
  }
  const changed = new Set<string>();
  function upsert(id: string, label: string, type: "vertex" | "edge") {
    if (
      !id ||
      typeof id !== "string" ||
      typeof label !== "string" ||
      changed.has(id)
    ) {
      throw new Error("Use unique IDs and string labels");
    }
    changed.add(id);
    let cell = cells.get(id);
    if (!cell) {
      cell = doc.createElement("mxCell");
      cell.id = id;
      cell.setAttribute(type, "1");
      const g = doc.createElement("mxGeometry");
      g.setAttribute("as", "geometry");
      cell.append(g);
      root.append(cell);
      cells.set(id, cell);
    }
    if (!cell.hasAttribute(type)) throw new Error(`ID conflict: ${id}`);
    cell.setAttribute("value", label);
    return cell;
  }
  const fresh = new Set<string>();
  for (const { id, label, parent, kind } of nodes) {
    if (!kinds.includes(kind)) throw new Error(`Unsupported kind: ${kind}`);
    const cell = upsert(id, label, "vertex");
    if (cell.getAttribute("parent") !== parent || cellKind(cell) !== kind) {
      if (
        !Object.hasOwn(groups, kind) &&
        Array.from(cells.values()).some((c) => c.getAttribute("parent") === id)
      ) {
        throw new Error(`Cannot replace a non-empty group: ${id}`);
      }
      fresh.add(id);
      const g = cell.querySelector("mxGeometry")!;
      const icon = colors.has(kind) || resources.includes(kind);
      g.setAttribute("width", icon ? "60" : "150");
      g.setAttribute("height", "60");
      g.removeAttribute("x");
      g.removeAttribute("y");
      cell.setAttribute("kind", kind);
      cell.setAttribute("parent", parent);
      cell.setAttribute("style", style(kind));
    }
  }
  for (const node of nodes) {
    const seen = new Set([node.id]);
    let parent = node.parent;
    while (parent !== "1") {
      const group = cells.get(parent);
      if (
        !group ||
        seen.has(parent) ||
        !Object.hasOwn(groups, cellKind(group) ?? "")
      ) {
        throw new Error(`Invalid or circular parent: ${parent}`);
      }
      seen.add(parent);
      parent = group.getAttribute("parent") ?? "";
    }
  }
  for (const { id, label, source, target } of edges) {
    if (
      ![source, target].every((key) => cells.get(key)?.hasAttribute("vertex"))
    ) {
      throw new Error(`Unknown endpoint for ${id}`);
    }
    const cell = upsert(id, label, "edge");
    cell.setAttribute("source", source);
    cell.setAttribute("target", target);
    cell.setAttribute("parent", "1");
    cell.setAttribute(
      "style",
      "edgeStyle=orthogonalEdgeStyle;rounded=1;endArrow=block;html=0;",
    );
    cell.querySelector("mxGeometry")!.setAttribute("relative", "1");
  }
  if (
    edit.layout !== undefined &&
    !["resolve", "reflow", "routes"].includes(edit.layout)
  ) {
    throw new Error("Unknown layout mode");
  }
  const positions = new Map<string, Position>();
  for (const move of edit.positions ?? []) {
    if (
      positions.has(move.id) ||
      ![move.x, move.y].every(
        (value) => Number.isFinite(value) && value >= 0 && value <= 1_000_000,
      )
    ) {
      throw new Error(
        "Use one position per node with valid canvas coordinates",
      );
    }
    positions.set(move.id, move);
  }
  if (
    nodes.length ||
    positions.size ||
    edit.layout === "resolve" ||
    edit.layout === "reflow"
  ) {
    arrange(cells, "1", { positions, fresh, reflow: edit.layout === "reflow" });
    if (positions.size) {
      throw new Error(
        `Cannot position these IDs: ${[...positions.keys()].join(", ")}`,
      );
    }
  }
  const routed =
    edit.layout || edit.positions?.length || edges.length || fresh.size
      ? routeLines(cells, Boolean(edit.layout))
      : 0;
  return {
    routed,
    xml: new XMLSerializer().serializeToString(doc),
    diagram: describe(drawing),
  };
}
