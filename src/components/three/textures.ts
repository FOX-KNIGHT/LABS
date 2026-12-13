// Pictures drawn at run time and used as textures, so the 3D view needs no image files and no network.
import * as THREE from "three";

const cache = new Map<string, THREE.CanvasTexture>();

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d") as CanvasRenderingContext2D];
}

export function make(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, pixelated = false): THREE.CanvasTexture {
  const hit = cache.get(key);
  if (hit) return hit;
  const [c, g] = canvas(w, h);
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (pixelated) {
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
  }
  cache.set(key, t);
  return t;
}

/** 830-point breadboard top: holes in two blocks, power rails with red and blue lines. 16.5 x 5.5 cm. */
export function breadboardTop(): THREE.CanvasTexture {
  return make("breadboard", 1650, 550, (g, w, h) => {
    const px = 100; // pixels per cm
    g.fillStyle = "#ebe8df";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#d6d2c6";
    g.fillRect(0, h / 2 - 22, w, 44); // centre channel
    const hole = (x: number, y: number) => {
      g.fillStyle = "#2a2b30";
      g.fillRect(x - 6, y - 6, 12, 12);
    };
    const pitch = 25.4;
    const x0 = 125;
    // two main blocks of 63 columns, 5 holes high each
    for (let c = 0; c < 63; c++) {
      const x = x0 + c * pitch;
      for (let r = 0; r < 5; r++) {
        hole(x, h / 2 - 50 - r * pitch);
        hole(x, h / 2 + 50 + r * pitch);
      }
    }
    // rails: groups of five with a gap
    for (const [y, color] of [[52, "#d9453a"], [52 + pitch, "#2f6fd6"], [h - 52 - pitch, "#d9453a"], [h - 52, "#2f6fd6"]] as [number, string][]) {
      g.fillStyle = color;
      g.fillRect(70, y - (y < h / 2 ? 24 : -24) - 2, w - 140, 4);
      let n = 0;
      for (let grp = 0; grp < 10; grp++) {
        for (let k = 0; k < 5; k++, n++) hole(95 + grp * (5 * pitch + 20) + k * pitch + 30, y);
      }
    }
    g.fillStyle = "#555";
    g.font = "bold 22px sans-serif";
    for (let c = 5; c <= 60; c += 5) {
      g.fillText(String(c), x0 + (c - 1) * pitch - 8, h / 2 - 14);
    }
    void px;
  });
}

/** Keypad key tops: 4 x 4 grid of dark keys with white labels. The picture covers a 6.9 x 6.9 cm area. */
export function keypadTop(): THREE.CanvasTexture {
  return make("keypad", 690, 690, (g, w, h) => {
    g.fillStyle = "#23262e";
    g.fillRect(0, 0, w, h);
    const labels = ["1", "2", "3", "A", "4", "5", "6", "B", "7", "8", "9", "C", "*", "0", "#", "D"];
    const cell = w / 4;
    labels.forEach((l, i) => {
      const x = (i % 4) * cell;
      const y = Math.floor(i / 4) * cell;
      g.fillStyle = i % 4 === 3 ? "#3a4050" : "#454b5b";
      g.beginPath();
      g.roundRect(x + 16, y + 16, cell - 32, cell - 32, 14);
      g.fill();
      g.fillStyle = "#f2f0ea";
      g.font = "bold 64px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(l, x + cell / 2, y + cell / 2 + 4);
    });
  });
}

/** The RC522 antenna: nested rounded loops drawn in pale metal on blue. */
export function rc522Top(): THREE.CanvasTexture {
  return make("rc522", 400, 600, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = "#d6dae2";
    g.lineWidth = 7;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.roundRect(34 + i * 18, 40 + i * 18, w - 68 - i * 36, 330 - i * 36, 22);
      g.stroke();
    }
    g.fillStyle = "#e9ecf2";
    g.font = "bold 28px sans-serif";
    g.textAlign = "center";
    g.fillText("RFID-RC522", w / 2, h - 150);
  });
}

/** The OLED screen with a few lines of text, drawn in blocky pixels. */
export function oledScreen(): THREE.CanvasTexture {
  return make(
    "oled",
    128,
    64,
    (g, w, h) => {
      g.fillStyle = "#02060d";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#7fd0ff";
      g.font = "bold 20px monospace";
      g.textBaseline = "top";
      g.fillText("AURIX", 6, 6);
      g.font = "12px monospace";
      g.fillText("IoT lab", 6, 30);
      g.fillText("24.5 C  61%", 6, 46);
      g.fillRect(100, 8, 20, 2);
      g.fillRect(100, 14, 14, 2);
      g.fillRect(100, 20, 8, 2);
    },
    true,
  );
}

/** The multimeter display: big seven-segment style digits. */
export function meterScreen(): THREE.CanvasTexture {
  return make("meter", 320, 128, (g, w, h) => {
    g.fillStyle = "#b9c7a5";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#26301d";
    g.font = "bold 84px monospace";
    g.textAlign = "right";
    g.textBaseline = "middle";
    g.fillText("3.30", w - 70, h / 2 + 6);
    g.font = "bold 34px sans-serif";
    g.textAlign = "left";
    g.fillText("V", w - 58, h / 2 + 22);
    g.font = "bold 20px sans-serif";
    g.fillText("DC", 14, 26);
  });
}

/** Fine metal mesh seen from above, for the gas sensor. */
export function meshTop(): THREE.CanvasTexture {
  return make("mesh", 256, 256, (g, w, h) => {
    g.fillStyle = "#8f959f";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#3b4048";
    g.lineWidth = 3;
    for (let i = 0; i <= w; i += 12) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i, h);
      g.stroke();
      g.beginPath();
      g.moveTo(0, i);
      g.lineTo(w, i);
      g.stroke();
    }
  });
}

/** Grille holes on the blue plastic of the DHT11. */
export function grille(): THREE.CanvasTexture {
  return make("grille", 256, 256, (g, w, h) => {
    g.fillStyle = "#2d78d6";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#14407f";
    for (let y = 22; y < h - 10; y += 30) {
      for (let x = 22; x < w - 10; x += 30) {
        g.beginPath();
        g.arc(x, y, 8, 0, Math.PI * 2);
        g.fill();
      }
    }
  });
}

/** Zig-zag track of a light-dependent resistor. */
export function ldrFace(): THREE.CanvasTexture {
  return make("ldr", 128, 128, (g, w, h) => {
    g.fillStyle = "#c9792b";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#5b3513";
    g.lineWidth = 8;
    g.beginPath();
    for (let y = 18; y < h - 10; y += 22) {
      g.moveTo(14, y);
      g.lineTo(w - 14, y);
      g.lineTo(w - 14, y + 11);
      g.lineTo(14, y + 11);
    }
    g.stroke();
  });
}

/** Silver shield of the ESP32 module with its markings. */
export function esp32Shield(): THREE.CanvasTexture {
  return make("esp32shield", 360, 400, (g, w, h) => {
    g.fillStyle = "#c9cdd5";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#a7acb6";
    g.lineWidth = 3;
    g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = "#3a3f49";
    g.textAlign = "center";
    g.font = "bold 50px sans-serif";
    g.fillText("ESP32", w / 2, 170);
    g.font = "bold 28px sans-serif";
    g.fillText("WROOM-32", w / 2, 220);
    g.font = "22px sans-serif";
    g.fillText("FCC ID  CE", w / 2, 300);
  });
}

/** The printed antenna meander at the top of the ESP32 module. */
export function esp32Antenna(): THREE.CanvasTexture {
  return make("esp32ant", 360, 130, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = "#0f1118";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#d8dce4";
    g.lineWidth = 8;
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(20, h - 18);
    let x = 20;
    let up = true;
    while (x < w - 40) {
      g.lineTo(x, up ? 22 : h - 18);
      x += 32;
      g.lineTo(x, up ? 22 : h - 18);
      up = !up;
    }
    g.stroke();
  });
}

/** Round label for a pin, used as a sprite. Not cached: callers keep it. */
export function textSprite(text: string): THREE.CanvasTexture {
  const [c, g] = canvas(256, 80);
  g.fillStyle = "rgba(10,15,31,.9)";
  g.beginPath();
  g.roundRect(4, 4, 248, 72, 18);
  g.fill();
  g.fillStyle = "#fff";
  g.font = "bold 40px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 128, 42);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A soft dark blob that stands in for a shadow under a part. */
export function softShadow(): THREE.CanvasTexture {
  return make("shadow", 256, 256, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2);
    grad.addColorStop(0, "rgba(0,0,0,0.55)");
    grad.addColorStop(0.55, "rgba(0,0,0,0.28)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.clearRect(0, 0, w, h);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
}

/** A faint centimetre grid that fades out towards the edge. `cells` is the width of the floor in cm. */
export function gridFloor(cells: number, lightTheme = false): THREE.CanvasTexture {
  return make(`grid:${cells}:${lightTheme ? "l" : "d"}`, 1024, 1024, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const step = w / cells;
    for (let i = 0; i <= cells; i++) {
      const major = i % 5 === 0;
      g.strokeStyle = lightTheme
        ? major ? "rgba(37,99,235,0.22)" : "rgba(37,99,235,0.09)"
        : major ? "rgba(66,133,244,0.36)" : "rgba(66,133,244,0.15)";
      g.lineWidth = major ? 2 : 1;
      g.beginPath();
      g.moveTo(i * step, 0);
      g.lineTo(i * step, h);
      g.moveTo(0, i * step);
      g.lineTo(w, i * step);
      g.stroke();
    }
    g.globalCompositeOperation = "destination-in";
    const fade = g.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w * 0.5);
    fade.addColorStop(0, "rgba(0,0,0,1)");
    fade.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "source-over";
  });
}
