// Pictures for the sensor, relay, keypad, breadboard and meter models. Drawn in the browser, like the ones in pcbart.ts.

import * as THREE from "three";
import { printTexture, type Silk } from "./pcbart";
import { make } from "./textures";

/**
 * One half of a solderless breadboard seen from above: 63 columns of five holes, the two power rails, row letters and
 * column numbers. 16.5 x 2.53 cm at 100 px per cm. `outerAtTop` puts the board edge (and the rails) at the top of the
 * picture, which is the far half of the board; the near half is drawn the other way up.
 */
export function breadboardHalf(outerAtTop: boolean): THREE.CanvasTexture {
  return make(`bb-half:${outerAtTop}`, 1650, 253, (g, w, h) => {
    const Y = (v: number) => (outerAtTop ? v : h - v); // v: distance from the outer edge
    g.fillStyle = "#ece9df";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 7000; i++) {
      g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.22)" : "rgba(120,110,90,0.07)";
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    const P = 25.4;
    const hole = (x: number, y: number) => {
      g.fillStyle = "#d4d0c3";
      g.beginPath();
      g.roundRect(x - 9, y - 9, 18, 18, 3);
      g.fill();
      g.fillStyle = "#17181c";
      g.beginPath();
      g.roundRect(x - 6.5, y - 6.5, 13, 13, 2);
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.14)";
      g.fillRect(x - 5, y + 4, 10, 1.5);
    };
    // the five-row blocks: 63 columns centred on the board
    for (let c = 1; c <= 63; c++) {
      const x = w / 2 + (c - 32) * P;
      for (let r = 0; r < 5; r++) hole(x, Y(123.4 + r * P));
    }
    // power rails: ten groups of five holes, with a gap between groups
    for (const v of [52, 52 + P]) {
      for (let grp = 0; grp < 10; grp++) {
        for (let k = 0; k < 5; k++) hole(w / 2 - 736.6 + (grp * 6 + k) * P, Y(v));
      }
    }
    // rail stripes and signs
    g.fillStyle = "#d9453a";
    g.fillRect(70, Y(30) - 2, w - 140, 4);
    g.fillStyle = "#2f6fd6";
    g.fillRect(70, Y(98) - 2, w - 140, 4);
    g.font = "bold 26px Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const x of [38, w - 38]) {
      g.fillStyle = "#d9453a";
      g.fillText("+", x, Y(52));
      g.fillStyle = "#2f6fd6";
      g.fillText("−", x, Y(52 + P));
    }
    // row letters and column numbers
    g.font = "bold 20px Arial, sans-serif";
    g.fillStyle = "#7b808a";
    const letters = outerAtTop ? "jihgf" : "abcde";
    for (let r = 0; r < 5; r++) {
      g.fillText(letters[r], 36, Y(123.4 + r * P));
      g.fillText(letters[r], w - 36, Y(123.4 + r * P));
    }
    g.font = "bold 17px Arial, sans-serif";
    for (let c = 1; c <= 63; c++) {
      if (c === 1 || c % 5 === 0) g.fillText(String(c), w / 2 + (c - 32) * P, Y(244));
    }
    // the groove on the channel side
    g.fillStyle = "rgba(0,0,0,0.28)";
    g.fillRect(0, Y(252) - (outerAtTop ? 0 : 1), w, 2);
    g.fillStyle = "rgba(255,255,255,0.35)";
    g.fillRect(0, Y(250) - (outerAtTop ? 0 : 1), w, 1.5);
    // a thin line between the rails and the blocks
    g.fillStyle = "rgba(0,0,0,0.12)";
    g.fillRect(0, Y(110), w, 1.5);
  });
}

/** The front of a DHT11: a grid of vent holes, and its name along the foot. A 1.4 x 1.8 cm picture with a clear background. */
export function dhtFace(): THREE.CanvasTexture {
  return make("dht-face", 280, 360, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 5; c++) {
        const x = 40 + c * 50;
        const y = 30 + r * 36;
        g.fillStyle = "rgba(255,255,255,0.22)";
        g.beginPath();
        g.arc(x + 1.5, y + 2.5, 14.5, 0, Math.PI * 2);
        g.fill();
        const grad = g.createRadialGradient(x - 3, y - 4, 1, x, y, 14);
        grad.addColorStop(0, "#071a40");
        grad.addColorStop(1, "#0d2c64");
        g.fillStyle = grad;
        g.beginPath();
        g.arc(x, y, 13, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.fillStyle = "#e6efff";
    g.font = "bold 42px Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("DHT11", w / 2, 328);
  });
}

/** The characters on a 4 x 4 keypad, over keys 1.675 cm apart. A 6.7 x 6.7 cm picture with a clear background. */
export function keypadLabels(): THREE.CanvasTexture {
  const keys = ["1", "2", "3", "A", "4", "5", "6", "B", "7", "8", "9", "C", "*", "0", "#", "D"];
  const items: Silk[] = keys.map((t, i) => ({ text: t, x: ((i % 4) - 1.5) * 1.675, z: (Math.floor(i / 4) - 1.5) * 1.675 + 0.03, size: 0.62, bold: true, color: i % 4 === 3 ? "#f2c36b" : "#f2f0ea" }));
  return printTexture("keypad-labels", 6.7, 6.7, items, "#f2f0ea", 100);
}

/** The eight printed lines on the ribbon of a keypad. A 2.3 x 3.1 cm picture. */
export function ribbonLines(): THREE.CanvasTexture {
  const items: Silk[] = Array.from({ length: 8 }, (_, i): Silk => ({ x: (i - 3.5) * 0.254, z: -1.45, to: [(i - 3.5) * 0.254, 1.45], lw: 0.07 }));
  return printTexture("ribbon-lines", 2.3, 3.1, items, "#eee6cf", 100);
}

/** The sticker on a micro servo. A 1.8 x 0.9 cm picture. */
export function servoLabel(): THREE.CanvasTexture {
  return printTexture(
    "servo-label",
    1.8,
    0.9,
    [
      { text: "SG90", x: -0.5, z: -0.12, size: 0.42, bold: true },
      { text: "9g MICRO SERVO", x: -0.14, z: 0.26, size: 0.15, bold: true },
      { box: [1.7, 0.8], x: 0, z: 0, r: 0.08, lw: 0.018 },
    ],
    "#eaf1ff",
    240,
  );
}

/** What is printed on the blue cube of a 5 V relay. A 1.84 x 1.49 cm picture. */
export function relayTop(): THREE.CanvasTexture {
  return printTexture(
    "relay-top",
    1.84,
    1.49,
    [
      { text: "SRD-05VDC-SL-C", x: 0, z: -0.5, size: 0.17, bold: true },
      { text: "10A 250VAC  10A 30VDC", x: 0, z: -0.2, size: 0.105, bold: true },
      { text: "10A 125VAC  10A 28VDC", x: 0, z: -0.03, size: 0.105, bold: true },
      { box: [0.56, 0.2], x: 0, z: 0.36, lw: 0.025 },
      { x: -0.28, z: 0.36, to: [-0.62, 0.36], lw: 0.025 },
      { x: 0.28, z: 0.36, to: [0.62, 0.36], lw: 0.025 },
      { text: "5V", x: 0, z: 0.36, size: 0.1, bold: true },
      { text: "COIL", x: 0, z: 0.58, size: 0.08, bold: true },
    ],
    "#e8f0ff",
    260,
  );
}

/** The sensitive face of a photoresistor: a zig-zag of dark cadmium sulphide between two gold combs. Round, 256 px. */
export function ldrCell(): THREE.CanvasTexture {
  return make("ldr-cell", 256, 256, (g, w, h) => {
    const grad = g.createRadialGradient(w * 0.4, h * 0.36, 8, w / 2, h / 2, w * 0.62);
    grad.addColorStop(0, "#e8c27d");
    grad.addColorStop(1, "#b98a45");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    // the zig-zag track
    g.strokeStyle = "#4f2d12";
    g.lineWidth = 11;
    g.lineJoin = "round";
    g.beginPath();
    const top = 40;
    const step = 22;
    for (let y = top, k = 0; y < h - 34; y += step, k++) {
      if (k % 2 === 0) {
        g.moveTo(34, y);
        g.lineTo(w - 34, y);
        g.lineTo(w - 34, y + step);
      } else {
        g.moveTo(w - 34, y);
        g.lineTo(34, y);
        g.lineTo(34, y + step);
      }
    }
    g.stroke();
    g.strokeStyle = "rgba(255,230,170,0.35)";
    g.lineWidth = 3;
    g.stroke();
    // electrodes
    g.fillStyle = "#e9d28e";
    g.fillRect(14, 20, 12, h - 40);
    g.fillRect(w - 26, 20, 12, h - 40);
    g.strokeStyle = "rgba(60,40,10,0.5)";
    g.lineWidth = 2;
    g.strokeRect(14, 20, 12, h - 40);
    g.strokeRect(w - 26, 20, 12, h - 40);
    // a ring where the metal case meets the glass
    g.strokeStyle = "rgba(255,255,255,0.5)";
    g.lineWidth = 6;
    g.beginPath();
    g.arc(w / 2, h / 2, w / 2 - 4, 0, Math.PI * 2);
    g.stroke();
  });
}

/** The face plate of the multimeter: the legend around the dial, the display frame and the three sockets. 6.2 x 12.0 cm at 100 px per cm. */
export function meterPlate(): THREE.CanvasTexture {
  return make("meter-plate", 620, 1200, (g, w, h) => {
    const px = 100;
    const cx = w / 2;
    // z runs down the picture: the display is at the top, the sockets at the bottom. Origin of the board = the centre of the plate.
    const X = (x: number) => cx + x * px;
    const Z = (z: number) => h / 2 + z * px;
    g.fillStyle = "#23262e";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.12)";
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    // the dial legend: ticks and labels on a circle around (0, 0.9)
    const dz = 0.9;
    g.strokeStyle = "#dfe3ea";
    g.fillStyle = "#dfe3ea";
    g.lineWidth = 3;
    g.lineCap = "round";
    const marks: [number, string][] = [
      [-130, "OFF"],
      [-95, "V∼"],
      [-60, "V⎓"],
      [-25, "Ω"],
      [10, "A⎓"],
      [45, "hFE"],
      [80, "▷|"],
      [115, "♪"],
    ];
    for (const [deg, label] of marks) {
      const a = (deg * Math.PI) / 180;
      const sx = Math.sin(a);
      const sz = -Math.cos(a);
      g.beginPath();
      g.moveTo(X(sx * 2.25), Z(dz + sz * 2.25));
      g.lineTo(X(sx * 2.5), Z(dz + sz * 2.5));
      g.stroke();
      g.font = "bold 24px Arial, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(label, X(sx * 2.85), Z(dz + sz * 2.85));
    }
    // sockets: a ring, a name and the maximum rating
    const jacks: [number, string, string, string][] = [
      [-1.7, "10A", "MAX", "#e0483c"],
      [0, "COM", "", "#dfe3ea"],
      [1.7, "VΩmA", "MAX 200mA", "#e0483c"],
    ];
    for (const [x, name, rating, col] of jacks) {
      g.strokeStyle = col;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(X(x), Z(5.4), 0.5 * px, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = "#dfe3ea";
      g.font = "bold 28px Arial, sans-serif";
      g.fillText(name, X(x), Z(4.5));
      if (rating) {
        g.font = "bold 15px Arial, sans-serif";
        g.fillText(rating, X(x), Z(4.0));
      }
    }
    // display frame label
    g.fillStyle = "#9aa1ae";
    g.font = "bold 18px Arial, sans-serif";
    g.fillText("DIGITAL MULTIMETER", cx, Z(-4.45));
  });
}
