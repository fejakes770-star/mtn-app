import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, Maximize2, Minimize2 } from "lucide-react";

const DEFAULT_HOME_COORDS = [
  { x: 7, y: 50, number: "1", pos: "GK", name: "GK" },
  { x: 20, y: 16, number: "2", pos: "RB", name: "DEF" },
  { x: 18, y: 38, number: "4", pos: "CB", name: "DEF" },
  { x: 18, y: 62, number: "6", pos: "CB", name: "DEF" },
  { x: 20, y: 84, number: "3", pos: "LB", name: "DEF" },
  { x: 34, y: 27, number: "8", pos: "CM", name: "MID" },
  { x: 31, y: 50, number: "5", pos: "CDM", name: "MID" },
  { x: 34, y: 73, number: "10", pos: "CAM", name: "MID" },
  { x: 45, y: 20, number: "7", pos: "RW", name: "FWD" },
  { x: 47, y: 50, number: "9", pos: "ST", name: "FWD" },
  { x: 45, y: 80, number: "11", pos: "LW", name: "FWD" },
];

const DEFAULT_AWAY_COORDS = [
  { x: 93, y: 50, number: "1", pos: "GK", name: "GK" },
  { x: 80, y: 16, number: "2", pos: "LB", name: "DEF" },
  { x: 82, y: 38, number: "4", pos: "CB", name: "DEF" },
  { x: 82, y: 62, number: "5", pos: "CB", name: "DEF" },
  { x: 80, y: 84, number: "3", pos: "RB", name: "DEF" },
  { x: 66, y: 27, number: "6", pos: "CM", name: "MID" },
  { x: 69, y: 50, number: "8", pos: "CDM", name: "MID" },
  { x: 66, y: 73, number: "10", pos: "CAM", name: "MID" },
  { x: 55, y: 20, number: "7", pos: "LW", name: "FWD" },
  { x: 53, y: 50, number: "9", pos: "ST", name: "FWD" },
  { x: 55, y: 80, number: "11", pos: "RW", name: "FWD" },
];

function ensureDistinctColors(homeHex = "#dc2626", awayHex = "#2563eb") {
  const clean = (h, fallback) => {
    const s = String(h || "").trim();
    return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
  };
  const hColor = clean(homeHex, "#dc2626");
  let aColor = clean(awayHex, "#2563eb");

  const hexToRgb = (hex) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
  const [r1, g1, b1] = hexToRgb(hColor);
  const [r2, g2, b2] = hexToRgb(aColor);
  const dist = Math.hypot(r1 - r2, g1 - g2, b1 - b2);
  if (dist < 90) {
    aColor = r1 > 140 ? "#2563eb" : "#facc15";
  }
  return { homeColor: hColor, awayColor: aColor };
}

// Project logical pitch coordinates (x: 0..100 left->right, y: 0..100 top->bottom) into 2.5D trapezoid canvas
function projectPitch(nx, ny, w, h) {
  const v = Math.max(0, Math.min(1, ny / 100));
  const u = Math.max(0, Math.min(1, nx / 100));
  const topY = h * 0.06;
  const botY = h * 0.94;
  // Perspective compression: top touchline narrower than bottom touchline
  const persp = 0.72 + 0.28 * v;
  const pitchW = w * 0.94 * persp;
  const leftEdge = (w - pitchW) * 0.5;
  // Mild non-linear depth compression so far-side appears further away
  const easedV = Math.pow(v, 1.07);
  return {
    px: leftEdge + u * pitchW,
    py: topY + easedV * (botY - topY),
    scale: 0.74 + 0.34 * v,
  };
}

function parseClockSeconds(clockDisplay = "", baseMinute = 0) {
  const str = String(clockDisplay || "").trim();
  const mmss = str.match(/(\d+)\s*:\s*(\d{1,2})/);
  if (mmss) {
    return parseInt(mmss[1], 10) * 60 + parseInt(mmss[2], 10);
  }
  const mins = parseInt(str.replace(/[^0-9]/g, ""), 10) || baseMinute || 1;
  return mins * 60;
}

export default function LiveMatchPitchCanvas({
  center,
  onBack,
  homeName,
  awayName,
  homeLogo,
  awayLogo,
}) {
  const canvasRef = useRef(null);
  const fullCanvasRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showNames, setShowNames] = useState(false);

  const isHalftime =
    String(center?.clockDisplay || "").toUpperCase().includes("HT") ||
    center?.liveGraphics?.phase === "halftime";

  const [tickSeconds, setTickSeconds] = useState(() =>
    parseClockSeconds(center?.clockDisplay, center?.minute)
  );

  useEffect(() => {
    setTickSeconds(parseClockSeconds(center?.clockDisplay, center?.minute));
  }, [center?.clockDisplay, center?.minute]);

  useEffect(() => {
    if (isHalftime) return undefined;
    const id = setInterval(() => {
      setTickSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [isHalftime]);

  const formattedClock = useMemo(() => {
    if (isHalftime) return "HT";
    const mins = Math.floor(tickSeconds / 60);
    const secs = String(tickSeconds % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  }, [isHalftime, tickSeconds]);

  const { homeColor, awayColor } = useMemo(
    () => ensureDistinctColors(center?.home?.color, center?.away?.color),
    [center?.away?.color, center?.home?.color]
  );

  const starters = useMemo(() => {
    const hRaw = center?.lineups?.homeStarters;
    const aRaw = center?.lineups?.awayStarters;
    const home =
      Array.isArray(hRaw) && hRaw.length >= 11
        ? hRaw.slice(0, 11).map((p, i) => ({
            x: typeof p.x === "number" ? p.x : DEFAULT_HOME_COORDS[i].x,
            y: typeof p.y === "number" ? p.y : DEFAULT_HOME_COORDS[i].y,
            number: p.shirtNumber || String(i + 1),
            name: p.shortName || p.name || "",
            isGk: i === 0 || String(p.position).toUpperCase() === "GK",
          }))
        : DEFAULT_HOME_COORDS.map((p, i) => ({ ...p, isGk: i === 0 }));

    const away =
      Array.isArray(aRaw) && aRaw.length >= 11
        ? aRaw.slice(0, 11).map((p, i) => ({
            x: typeof p.x === "number" ? p.x : DEFAULT_AWAY_COORDS[i].x,
            y: typeof p.y === "number" ? p.y : DEFAULT_AWAY_COORDS[i].y,
            number: p.shirtNumber || String(i + 1),
            name: p.shortName || p.name || "",
            isGk: i === 0 || String(p.position).toUpperCase() === "GK",
          }))
        : DEFAULT_AWAY_COORDS.map((p, i) => ({ ...p, isGk: i === 0 }));

    return { home, away };
  }, [center?.lineups?.awayStarters, center?.lineups?.homeStarters]);

  const simRef = useRef({
    homePos: starters.home.map((p) => ({ x: p.x, y: p.y, vx: 0, vy: 0 })),
    awayPos: starters.away.map((p) => ({ x: p.x, y: p.y, vx: 0, vy: 0 })),
    refPos: { x: 52, y: 48 },
    ball: { x: 50, y: 50, z: 0 },
    carrierSide: "home",
    carrierIdx: 9,
    passTimer: 0,
    passDuration: 1.6,
    passStart: { x: 50, y: 50 },
    passEnd: { x: 64, y: 45 },
  });

  useEffect(() => {
    simRef.current.homePos = starters.home.map((p) => ({ x: p.x, y: p.y, vx: 0, vy: 0 }));
    simRef.current.awayPos = starters.away.map((p) => ({ x: p.x, y: p.y, vx: 0, vy: 0 }));
  }, [starters]);

  const liveGraphicsRef = useRef(center?.liveGraphics || {});
  liveGraphicsRef.current = center?.liveGraphics || {};
  const colorsRef = useRef({ homeColor, awayColor });
  colorsRef.current = { homeColor, awayColor };
  const startersRef = useRef(starters);
  startersRef.current = starters;
  const showNamesRef = useRef(showNames);
  showNamesRef.current = showNames;

  // 60fps Canvas Animation Engine driven by ESPN & FotMob telemetry
  useEffect(() => {
    let animId = 0;
    let lastTime = performance.now();

    const drawPitchScene = (canvas, nowSec, dt) => {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const w = Math.round(rect.width * dpr);
      const h = Math.round(rect.height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      const cw = rect.width;
      const ch = rect.height;

      // 1. Dark turf margin backdrop
      ctx.fillStyle = "#173c11";
      ctx.fillRect(0, 0, cw, ch);

      // 2. Mowed green vertical stripes (12 alternating bands in perspective)
      const stripes = 12;
      for (let i = 0; i < stripes; i++) {
        const u0 = (i / stripes) * 100;
        const u1 = ((i + 1) / stripes) * 100;
        const tl = projectPitch(u0, 0, cw, ch);
        const tr = projectPitch(u1, 0, cw, ch);
        const br = projectPitch(u1, 100, cw, ch);
        const bl = projectPitch(u0, 100, cw, ch);

        ctx.beginPath();
        ctx.moveTo(tl.px, tl.py - 8);
        ctx.lineTo(tr.px, tr.py - 8);
        ctx.lineTo(br.px, br.py + 12);
        ctx.lineTo(bl.px, bl.py + 12);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? "#2e741e" : "#3a8826";
        ctx.fill();
      }

      // Subtle stadium top/bottom vignette
      const grad = ctx.createLinearGradient(0, 0, 0, ch);
      grad.addColorStop(0, "rgba(0,0,0,0.34)");
      grad.addColorStop(0.22, "rgba(0,0,0,0)");
      grad.addColorStop(0.8, "rgba(0,0,0,0)");
      grad.addColorStop(1, "rgba(0,0,0,0.36)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);

      // 3. Chalk Pitch Markings in Perspective
      const drawPolyLine = (pts, close = false) => {
        ctx.beginPath();
        pts.forEach(([x, y], idx) => {
          const p = projectPitch(x, y, cw, ch);
          if (idx === 0) ctx.moveTo(p.px, p.py);
          else ctx.lineTo(p.px, p.py);
        });
        if (close) ctx.closePath();
        ctx.stroke();
      };

      ctx.strokeStyle = "rgba(255,255,255,0.78)";
      ctx.lineWidth = 1.6;

      // Outer touchline & goal lines
      drawPolyLine(
        [
          [0, 0],
          [100, 0],
          [100, 100],
          [0, 100],
        ],
        true
      );
      // Halfway line
      drawPolyLine([
        [50, 0],
        [50, 100],
      ]);

      // Center circle (sampled in perspective)
      ctx.beginPath();
      for (let a = 0; a <= 36; a++) {
        const rad = (a / 36) * Math.PI * 2;
        const px = 50 + Math.cos(rad) * 9.5;
        const py = 50 + Math.sin(rad) * 14.5;
        const proj = projectPitch(px, py, cw, ch);
        if (a === 0) ctx.moveTo(proj.px, proj.py);
        else ctx.lineTo(proj.px, proj.py);
      }
      ctx.stroke();

      // Center spot
      const cSpot = projectPitch(50, 50, cw, ch);
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath();
      ctx.arc(cSpot.px, cSpot.py, 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Left Penalty Box + 6-yd box + Goal Net
      drawPolyLine([
        [0, 21],
        [16.5, 21],
        [16.5, 79],
        [0, 79],
      ]);
      drawPolyLine([
        [0, 36.5],
        [5.5, 36.5],
        [5.5, 63.5],
        [0, 63.5],
      ]);
      // Left goal frame
      ctx.strokeStyle = "rgba(255,255,255,0.92)";
      drawPolyLine([
        [0, 44],
        [-2.2, 44],
        [-2.2, 56],
        [0, 56],
      ]);
      ctx.strokeStyle = "rgba(255,255,255,0.78)";

      // Right Penalty Box + 6-yd box + Goal Net
      drawPolyLine([
        [100, 21],
        [83.5, 21],
        [83.5, 79],
        [100, 79],
      ]);
      drawPolyLine([
        [100, 36.5],
        [94.5, 36.5],
        [94.5, 63.5],
        [100, 63.5],
      ]);
      ctx.strokeStyle = "rgba(255,255,255,0.92)";
      drawPolyLine([
        [100, 44],
        [102.2, 44],
        [102.2, 56],
        [100, 56],
      ]);
      ctx.strokeStyle = "rgba(255,255,255,0.78)";

      // Penalty arcs
      const drawArc = (cx, cy, rx, ry, startA, endA) => {
        ctx.beginPath();
        for (let s = 0; s <= 18; s++) {
          const t = startA + (s / 18) * (endA - startA);
          const p = projectPitch(cx + Math.cos(t) * rx, cy + Math.sin(t) * ry, cw, ch);
          if (s === 0) ctx.moveTo(p.px, p.py);
          else ctx.lineTo(p.px, p.py);
        }
        ctx.stroke();
      };
      drawArc(11, 50, 8.2, 12.5, -0.68, 0.68);
      drawArc(89, 50, 8.2, 12.5, Math.PI - 0.68, Math.PI + 0.68);

      // 4. Advance Simulation State using liveGraphics telemetry
      const lg = liveGraphicsRef.current || {};
      const sim = simRef.current;
      const phase = lg.phase || "buildup";
      const possSide = lg.possessionSide === "away" ? "away" : "home";
      const targetAnchor = lg.ballTarget || { x: possSide === "home" ? 64 : 36, y: 50 };

      sim.passTimer += dt;
      if (sim.passTimer >= sim.passDuration) {
        sim.passTimer = 0;
        sim.passDuration = phase === "shot" || phase === "goal" ? 0.9 : 1.2 + Math.random() * 1.1;
        sim.passStart = { x: sim.ball.x, y: sim.ball.y };

        if (phase === "halftime") {
          sim.passEnd = { x: 50, y: 50 };
        } else if (phase === "goal") {
          sim.passEnd = { x: possSide === "home" ? 99 : 1, y: 49 + (Math.random() - 0.5) * 6 };
        } else if (phase === "shot") {
          sim.passEnd = { x: possSide === "home" ? 96 : 4, y: 45 + (Math.random() - 0.5) * 14 };
        } else {
          // Pick a teammate near the live target zone to pass the ball to
          const squad = possSide === "home" ? sim.homePos : sim.awayPos;
          const ranked = squad
            .map((p, idx) => ({
              idx,
              p,
              dist: idx === 0 ? 999 : Math.hypot(p.x - targetAnchor.x, p.y - targetAnchor.y) + Math.random() * 16,
            }))
            .sort((a, b) => a.dist - b.dist);
          const pick = ranked[Math.floor(Math.random() * Math.min(4, ranked.length))] || ranked[0];
          sim.carrierSide = possSide;
          sim.carrierIdx = pick.idx;
          sim.passEnd = {
            x: Math.max(6, Math.min(94, pick.p.x + (Math.random() - 0.5) * 6)),
            y: Math.max(10, Math.min(90, pick.p.y + (Math.random() - 0.5) * 6)),
          };
        }
      }

      const pt = Math.min(1, sim.passTimer / sim.passDuration);
      const ease = 1 - Math.pow(1 - pt, 2.2);
      sim.ball.x = sim.passStart.x + (sim.passEnd.x - sim.passStart.x) * ease;
      sim.ball.y = sim.passStart.y + (sim.passEnd.y - sim.passStart.y) * ease;
      sim.ball.z = Math.sin(pt * Math.PI) * (phase === "shot" || phase === "corner" ? 11 : 4.2);

      // Update 22 players smoothly toward formation + tactical live shift
      const shiftX =
        phase === "halftime"
          ? 0
          : possSide === "home"
            ? phase === "attack" || phase === "shot"
              ? 13
              : 7
            : phase === "attack" || phase === "shot"
              ? -13
              : -7;
      const ballBiasY = (sim.ball.y - 50) * 0.22;

      const updateTeam = (baseArr, liveArr, side) => {
        for (let i = 0; i < baseArr.length; i++) {
          const base = baseArr[i];
          const cur = liveArr[i];
          if (!cur) continue;
          let tx = base.x;
          let ty = base.y;

          if (base.isGk) {
            tx = side === "home" ? Math.min(13, Math.max(4, base.x + shiftX * 0.15)) : Math.max(87, Math.min(96, base.x + shiftX * 0.15));
            ty = 50 + (sim.ball.y - 50) * 0.16;
          } else {
            tx = Math.max(8, Math.min(92, base.x + shiftX + Math.sin(nowSec * 1.3 + i * 1.9) * 2.4));
            ty = Math.max(9, Math.min(91, base.y + ballBiasY + Math.cos(nowSec * 1.1 + i * 2.3) * 2.8));

            // Closest outfield player pressures/runs to the ball
            const distToBall = Math.hypot(cur.x - sim.ball.x, cur.y - sim.ball.y);
            if (distToBall < 14 && phase !== "halftime") {
              tx = tx * 0.45 + sim.ball.x * 0.55;
              ty = ty * 0.45 + sim.ball.y * 0.55;
            }
          }

          cur.x += (tx - cur.x) * Math.min(1, dt * 3.2);
          cur.y += (ty - cur.y) * Math.min(1, dt * 3.2);
        }
      };

      updateTeam(startersRef.current.home, sim.homePos, "home");
      updateTeam(startersRef.current.away, sim.awayPos, "away");

      // Referee orbits near play without overlapping
      const refTargetX = Math.max(20, Math.min(80, sim.ball.x * 0.75 + 12));
      const refTargetY = Math.max(18, Math.min(82, sim.ball.y + (sim.ball.y > 50 ? -12 : 12)));
      sim.refPos.x += (refTargetX - sim.refPos.x) * Math.min(1, dt * 2.2);
      sim.refPos.y += (refTargetY - sim.refPos.y) * Math.min(1, dt * 2.2);

      // 5. Render Entities Depth-Sorted by screen Y (so closer players overlap further ones cleanly!)
      const entities = [];
      sim.homePos.forEach((p, idx) => {
        const meta = startersRef.current.home[idx];
        entities.push({
          kind: "player",
          side: "home",
          x: p.x,
          y: p.y,
          color: meta?.isGk ? "#eab308" : colorsRef.current.homeColor,
          shortsColor: "#ffffff",
          number: meta?.number || "",
          name: meta?.name || "",
          idx,
        });
      });
      sim.awayPos.forEach((p, idx) => {
        const meta = startersRef.current.away[idx];
        entities.push({
          kind: "player",
          side: "away",
          x: p.x,
          y: p.y,
          color: meta?.isGk ? "#10b981" : colorsRef.current.awayColor,
          shortsColor: "#0f172a",
          number: meta?.number || "",
          name: meta?.name || "",
          idx,
        });
      });
      entities.push({
        kind: "referee",
        x: sim.refPos.x,
        y: sim.refPos.y,
        color: "#171717",
        shortsColor: "#171717",
        idx: 99,
      });
      entities.push({
        kind: "ball",
        x: sim.ball.x,
        y: sim.ball.y,
        z: sim.ball.z,
      });

      entities.sort((a, b) => a.y - b.y);

      for (const ent of entities) {
        const proj = projectPitch(ent.x, ent.y, cw, ch);
        if (ent.kind === "ball") {
          // Ball shadow
          ctx.fillStyle = "rgba(0,0,0,0.45)";
          ctx.beginPath();
          ctx.ellipse(proj.px, proj.py + 2, 4.2 * proj.scale, 2.1 * proj.scale, 0, 0, Math.PI * 2);
          ctx.fill();

          // Ball halo during goal/shot
          if (phase === "goal" || phase === "shot") {
            ctx.strokeStyle = phase === "goal" ? "rgba(250,204,21,0.85)" : "rgba(255,255,255,0.65)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(proj.px, proj.py - ent.z, 9 * proj.scale, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Soccer ball sphere
          ctx.fillStyle = "#ffffff";
          ctx.strokeStyle = "#111111";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(proj.px, proj.py - ent.z, 3.8 * proj.scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          continue;
        }

        const sc = proj.scale;
        const stride = Math.sin(nowSec * 7.5 + ent.idx * 1.4) * 2.2 * sc;

        // Ground shadow
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.beginPath();
        ctx.ellipse(proj.px, proj.py + 1.5 * sc, 5.5 * sc, 2.5 * sc, 0, 0, Math.PI * 2);
        ctx.fill();

        // Active carrier pulse ring
        if (
          ent.kind === "player" &&
          ent.side === sim.carrierSide &&
          ent.idx === sim.carrierIdx
        ) {
          ctx.strokeStyle = "rgba(255,255,255,0.85)";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(proj.px, proj.py + 1 * sc, 8.5 * sc, 4 * sc, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Legs (running stride)
        ctx.strokeStyle = "#f1d2b6";
        ctx.lineWidth = 2 * sc;
        ctx.beginPath();
        ctx.moveTo(proj.px - 1.8 * sc, proj.py - 4 * sc);
        ctx.lineTo(proj.px - 2.1 * sc - stride * 0.4, proj.py + 0.5 * sc);
        ctx.moveTo(proj.px + 1.8 * sc, proj.py - 4 * sc);
        ctx.lineTo(proj.px + 2.1 * sc + stride * 0.4, proj.py + 0.5 * sc);
        ctx.stroke();

        // Shorts
        ctx.fillStyle = ent.shortsColor;
        ctx.fillRect(proj.px - 3.6 * sc, proj.py - 7.5 * sc, 7.2 * sc, 4 * sc);

        // Jersey Torso
        ctx.fillStyle = ent.color;
        ctx.beginPath();
        ctx.roundRect(proj.px - 4.4 * sc, proj.py - 14.5 * sc, 8.8 * sc, 7.5 * sc, 2.2 * sc);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.45)";
        ctx.lineWidth = 0.7;
        ctx.stroke();

        // Head
        ctx.fillStyle = ent.idx % 3 === 0 ? "#8d5524" : "#f1c27d";
        ctx.beginPath();
        ctx.arc(proj.px, proj.py - 17.5 * sc, 2.7 * sc, 0, Math.PI * 2);
        ctx.fill();

        // Player short name / number badge if toggled on
        if (showNamesRef.current && ent.kind === "player" && ent.name) {
          ctx.font = `700 ${Math.round(9 * sc)}px Inter, system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.fillStyle = "rgba(0,0,0,0.65)";
          const label = `${ent.number ? `${ent.number} ` : ""}${ent.name}`;
          const tw = ctx.measureText(label).width + 6;
          ctx.fillRect(proj.px - tw / 2, proj.py - 28 * sc, tw, 11 * sc);
          ctx.fillStyle = "#ffffff";
          ctx.fillText(label, proj.px, proj.py - 20 * sc);
        }
      }

      ctx.restore();
    };

    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const nowSec = now / 1000;
      drawPitchScene(canvasRef.current, nowSec, dt);
      if (fullCanvasRef.current) {
        drawPitchScene(fullCanvasRef.current, nowSec, dt);
      }
      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, []);

  const homeScore = center?.home?.score ?? 0;
  const awayScore = center?.away?.score ?? 0;

  const renderPitchViewport = (fullscreenMode) => (
    <div
      className={`relative w-full overflow-hidden bg-[#173c11] ${
        fullscreenMode ? "h-full" : "h-[248px]"
      }`}
    >
      <canvas
        ref={fullscreenMode ? fullCanvasRef : canvasRef}
        onClick={() => setShowNames((v) => !v)}
        className="block h-full w-full cursor-pointer"
      />

      {/* Top Left: Back button + Compact Live Score Strip */}
      <div className="pointer-events-none absolute left-2.5 top-[max(10px,env(safe-area-inset-top))] flex items-center gap-1.5">
        {!fullscreenMode && onBack && (
          <button
            type="button"
            aria-label="Back"
            onClick={onBack}
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur transition-colors hover:bg-black/80"
          >
            <ChevronLeft className="h-5 w-5 stroke-[2.5]" />
          </button>
        )}

        <div className="flex items-center gap-2 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 text-[12px] font-extrabold text-white backdrop-blur">
          {homeLogo && (
            <img
              src={homeLogo}
              alt={homeName}
              referrerPolicy="no-referrer"
              className="h-4 w-4 object-contain"
            />
          )}
          <span className="tabular-nums">
            {homeScore} - {awayScore}
          </span>
          {awayLogo && (
            <img
              src={awayLogo}
              alt={awayName}
              referrerPolicy="no-referrer"
              className="h-4 w-4 object-contain"
            />
          )}
        </div>
      </div>

      {/* Top Right: Live Clock + Fullscreen Toggle (matches mockup exactly) */}
      <div className="pointer-events-none absolute right-2.5 top-[max(10px,env(safe-area-inset-top))] flex items-center gap-1.5">
        <div className="flex items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-3 py-1 text-[12px] font-extrabold text-white tabular-nums backdrop-blur">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#22c55e]" />
          <span>Live • {formattedClock}</span>
        </div>

        <button
          type="button"
          aria-label={fullscreenMode ? "Exit fullscreen pitch" : "Expand live pitch"}
          onClick={() => setIsFullscreen((v) => !v)}
          className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-black/65 text-white backdrop-blur transition-colors hover:bg-black/85"
        >
          {fullscreenMode ? (
            <Minimize2 className="h-4 w-4" />
          ) : (
            <Maximize2 className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Bottom Left & Right: Attack Direction Badges (matches mockup exactly) */}
      <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-black/65 px-2.5 py-1 text-[11.5px] font-bold text-white backdrop-blur">
          <span
            className="text-[13px] font-black leading-none"
            style={{ color: homeColor }}
          >
            ←
          </span>
          <span className="max-w-[110px] truncate">{homeName}</span>
        </span>

        {center?.liveGraphics?.lastPlayText && (
          <span className="hidden max-w-[190px] truncate rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-semibold text-white/85 backdrop-blur sm:inline-block">
            {center.liveGraphics.lastPlayText}
          </span>
        )}

        <span className="inline-flex items-center gap-1.5 rounded-md bg-black/65 px-2.5 py-1 text-[11.5px] font-bold text-white backdrop-blur">
          <span className="max-w-[110px] truncate">{awayName}</span>
          <span
            className="text-[13px] font-black leading-none"
            style={{ color: awayColor }}
          >
            →
          </span>
        </span>
      </div>
    </div>
  );

  return (
    <>
      {renderPitchViewport(false)}

      {isFullscreen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#0b1f09]">
          <div className="flex-1">{renderPitchViewport(true)}</div>
          {center?.liveGraphics?.lastPlayText && (
            <div className="border-t border-white/10 bg-[#121212] px-4 py-2.5 text-center text-[12px] font-semibold text-white/90">
              {center.liveGraphics.lastPlayText}
            </div>
          )}
        </div>
      )}
    </>
  );
}
