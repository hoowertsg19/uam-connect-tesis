export interface Point {
  x: number;
  y: number;
}

interface Arc {
  start: Point;
  control: Point;
  end: Point;
}

function arc(start: Point, end: Point): Arc {
  return {
    start,
    control: {
      x: (start.x + end.x) / 2,
      y: Math.min(start.y, end.y) - Math.min(Math.abs(start.x - end.x) * 0.16, 39),
    },
    end,
  };
}

function pointAt({ start, control, end }: Arc, t: number): Point {
  const rest = 1 - t;
  return {
    x: rest * rest * start.x + 2 * rest * t * control.x + t * t * end.x,
    y: rest * rest * start.y + 2 * rest * t * control.y + t * t * end.y,
  };
}

export function drawConnection(
  context: CanvasRenderingContext2D,
  origin: Point,
  hub: Point,
  destination: Point,
  progress: number,
  reducedMotion: boolean,
) {
  const first = arc(origin, hub);
  const second = arc(hub, destination);
  context.save();
  context.strokeStyle = "#007a87";
  context.lineWidth = 1.5;
  context.lineCap = "round";
  context.globalAlpha = 0.65;
  context.setLineDash([3, 6]);
  context.lineDashOffset = reducedMotion ? 0 : -progress * 30;
  context.beginPath();
  context.moveTo(origin.x, origin.y);
  context.quadraticCurveTo(first.control.x, first.control.y, hub.x, hub.y);
  context.quadraticCurveTo(second.control.x, second.control.y, destination.x, destination.y);
  context.stroke();

  context.setLineDash([]);
  context.globalAlpha = 1;
  context.fillStyle = "#007a87";
  for (const point of [origin, destination]) {
    context.beginPath();
    context.arc(point.x, point.y, 3, 0, Math.PI * 2);
    context.fill();
  }

  if (!reducedMotion && progress > 0.12 && progress < 0.86) {
    const travel = (progress - 0.12) / 0.74;
    const u = travel * travel * (3 - 2 * travel);
    const packet = u < 0.5 ? pointAt(first, u * 2) : pointAt(second, u * 2 - 1);
    context.translate(packet.x, packet.y);
    context.fillStyle = "#fff";
    context.beginPath();
    context.roundRect(-7, -8.5, 14, 17, 3);
    context.fill();
    context.stroke();
    context.beginPath();
    context.moveTo(-3, -2.5);
    context.lineTo(3, -2.5);
    context.moveTo(-3, 2.5);
    context.lineTo(2, 2.5);
    context.stroke();
  }
  context.restore();
}
