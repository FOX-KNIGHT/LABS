"use client";
// The "Try it" tab of a part guide: a small simulation you can play with, so you see what a part does before you wire it.
// The numbers come from src/lib/sim.ts, which has tests. Nothing here talks to a real device.

import { useEffect, useRef, useState, type ComponentType } from "react";
import type { PartId } from "@/content/part-types";
import {
  adc12, BAND_HEX, beepGapMs, bits8, breadboardNet, cmFromEcho, DEMO_CARDS, dht11Frame, dht11Valid, divider, echoMicros, formatOhms, hex, irOutput, KEYPAD_LAYOUT, ldrOhms, ldrVolts,
  ledCurrentMa, ledVerdict, mq2Analog, mq2Digital, oledLines, pirStep, relayEnergised, resistorBands, rfidRead, servoDutyPercent, servoPulseUs, ultrasonicSees, uidCheck,
  type BreadboardRow, type PirState,
} from "@/lib/sim";
import { cn } from "@/components/styles";
import { Choice, Figure, Range, SimCard, Stats, Switch, useClock } from "./sim-kit";

const Level = ({ v }: { v: "HIGH" | "LOW" }) => <span className={cn("rounded-full px-2.5 py-0.5 text-sm font-black", v === "HIGH" ? "bg-green/15 text-green-t" : "bg-fg/10 text-soft")}>{v}</span>;

// ───────────────────────── servo ─────────────────────────
function ServoSim() {
  const [angle, setAngle] = useState(90);
  const [sweep, setSweep] = useState(false);
  const t = useClock(sweep);
  const shown = sweep ? Math.round(90 + 90 * Math.sin(t * 1.6)) : angle;
  const us = servoPulseUs(shown);
  const rad = (shown * Math.PI) / 180;
  const tip = { x: 150 + 78 * Math.cos(rad), y: 130 - 78 * Math.sin(rad) };
  return (
    <SimCard
      lead="Move the slider and watch the horn. The ESP32 sends a pulse 50 times a second, and the width of each pulse decides the angle."
      code={`servo.write(${shown});   // ${shown} degrees is a ${us} µs pulse, repeated every 20 ms`}
      note="Power the servo from 5 V, share GND with the ESP32, and never force the horn by hand while it is powered. A blocked servo can pull over 600 mA."
    >
      <Figure label={`A servo horn pointing at ${shown} degrees`}>
        <svg viewBox="0 0 300 160" aria-hidden className="mx-auto w-full max-w-md">
          <path d="M 72 130 A 78 78 0 0 1 228 130" className="fill-none stroke-line" strokeWidth="2" strokeDasharray="4 5" />
          {[0, 90, 180].map((a) => (
            <text key={a} x={150 + 98 * Math.cos((a * Math.PI) / 180)} y={134 - 98 * Math.sin((a * Math.PI) / 180)} textAnchor="middle" className="fill-muted text-[11px] font-bold">{a}°</text>
          ))}
          <rect x="95" y="128" width="110" height="26" rx="6" className="fill-blue" />
          <line x1="150" y1="130" x2={tip.x} y2={tip.y} className="stroke-fg" strokeWidth="9" strokeLinecap="round" />
          <circle cx="150" cy="130" r="11" className="fill-panel stroke-fg" strokeWidth="3" />
        </svg>
      </Figure>
      <Range label="Angle" value={angle} min={0} max={180} unit="°" onChange={(v) => { setSweep(false); setAngle(v); }} />
      <Switch label="Sweep back and forth" on={sweep} onChange={setSweep} />
      <Stats items={[{ label: "Angle", value: `${shown}°` }, { label: "Pulse width", value: `${us} µs` }, { label: "Pulse repeats", value: "every 20 ms" }, { label: "Pulse is on for", value: `${servoDutyPercent(us)}%` }]} />
    </SimCard>
  );
}

// ───────────────────────── ultrasonic ─────────────────────────
function UltrasonicSim() {
  const [cm, setCm] = useState(80);
  const [run, setRun] = useState(true);
  const t = useClock(run);
  const sees = ultrasonicSees(cm);
  const us = echoMicros(cm);
  const x0 = 34;
  const ox = x0 + (Math.min(cm, 400) / 400) * 230;
  const p = (t % 2.4) / 2.4;
  const going = p < 0.5;
  const dx = going ? x0 + ((ox - x0) * p) / 0.5 : ox - ((ox - x0) * (p - 0.5)) / 0.5;
  return (
    <SimCard
      lead="The sensor sends out a burst of sound you cannot hear and times how long the echo takes to come back. Slide the object closer and further away."
      code={`digitalWrite(TRIG, HIGH); delayMicroseconds(10); digitalWrite(TRIG, LOW);\nlong us = pulseIn(ECHO, HIGH, 30000);   // ${sees ? `${us} µs` : "no echo: it gives up after 30 ms"}\nfloat cm = us * 0.0343 / 2;             // sound travels 0.0343 cm every µs, out and back`}
      note="Soft things such as cloth and foam, and surfaces tilted away from the sensor, send back a weak echo. Test with a flat, hard surface first."
    >
      <Figure label={`An object ${cm} centimetres from the ultrasonic sensor`}>
        <svg viewBox="0 0 320 110" aria-hidden className="mx-auto w-full max-w-lg">
          <rect x="6" y="30" width="26" height="50" rx="5" className="fill-blue" />
          <circle cx="19" cy="45" r="7" className="fill-panel" />
          <circle cx="19" cy="65" r="7" className="fill-panel" />
          <line x1={x0} y1="55" x2="312" y2="55" className="stroke-line" strokeWidth="2" strokeDasharray="3 5" />
          {sees ? <rect x={ox} y="30" width="12" height="50" rx="3" className="fill-fg/70" /> : null}
          {run ? <circle cx={dx} cy="55" r="7" className={going ? "fill-blue" : "fill-red"} opacity={sees || going ? 1 : 0.25} /> : null}
          <text x={sees ? ox + 6 : 300} y="98" textAnchor="middle" className="fill-muted text-[12px] font-bold">{sees ? `${cm} cm` : "no echo"}</text>
        </svg>
      </Figure>
      <Range label="Distance to the object" value={cm} min={1} max={450} unit=" cm" onChange={setCm} hint="The sensor works from 2 cm to about 400 cm." />
      <Switch label="Show the sound travelling" on={run} onChange={setRun} />
      <Stats items={[{ label: "ECHO pulse", value: sees ? `${us.toLocaleString("en")} µs` : "none", tone: sees ? undefined : "bad" }, { label: "Distance your code reads", value: sees ? `${cmFromEcho(us)} cm` : "0 (timed out)", tone: sees ? undefined : "bad" }, { label: "TRIG pulse", value: "10 µs" }, { label: "Round trip of sound", value: `${(us / 1000).toFixed(1)} ms` }]} />
    </SimCard>
  );
}

// ───────────────────────── IR obstacle ─────────────────────────
function IrSim() {
  const [cm, setCm] = useState(18);
  const [reach, setReach] = useState(15);
  const [black, setBlack] = useState(false);
  const out = irOutput(cm, reach, black);
  const eff = black ? Math.round(reach * 0.4) : reach;
  const ox = 52 + (Math.min(cm, 40) / 40) * 230;
  return (
    <SimCard
      lead="The sensor shines infrared light and watches for a reflection. The screw on the module sets how far away it still notices something."
      code={`pinMode(IR_PIN, INPUT);\nif (digitalRead(IR_PIN) == LOW) {   // now: ${out === "LOW" ? "LOW, something is there" : "HIGH, clear"}\n  // an object is in front of the sensor\n}`}
      note="Black and shiny objects, glass and strong sunlight fool this sensor. Always test with the real object your track will meet."
    >
      <Figure label={`The IR sensor output is ${out}`}>
        <svg viewBox="0 0 320 110" aria-hidden className="mx-auto w-full max-w-lg">
          <rect x="6" y="30" width="30" height="50" rx="5" className="fill-blue" />
          <circle cx="26" cy="43" r="5" className={out === "LOW" ? "fill-green" : "fill-fg/20"} />
          <polygon points="38,55 190,25 190,85" className="fill-red/15" />
          <line x1={52 + (eff / 40) * 230} y1="22" x2={52 + (eff / 40) * 230} y2="88" className="stroke-yellow" strokeWidth="2" strokeDasharray="4 4" />
          <rect x={ox} y="28" width="12" height="54" rx="3" className={black ? "fill-fg" : "fill-fg/45"} />
          <text x={52 + (eff / 40) * 230} y="102" textAnchor="middle" className="fill-muted text-[11px] font-bold">sees up to {eff} cm</text>
        </svg>
      </Figure>
      <Range label="Distance to the object" value={cm} min={0} max={40} unit=" cm" onChange={setCm} />
      <Range label="Range screw" value={reach} min={2} max={30} unit=" cm" onChange={setReach} hint="Turn the screw on the module to change this." />
      <Switch label="The object is black" on={black} onChange={setBlack} hint="Black surfaces reflect little light, so they are seen from much closer." />
      <Stats items={[{ label: "OUT pin", value: <Level v={out} /> }, { label: "digitalRead gives", value: out === "LOW" ? "0" : "1" }, { label: "Object seen", value: out === "LOW" ? "Yes" : "No", tone: out === "LOW" ? "good" : undefined }, { label: "Sees up to", value: `${eff} cm` }]} />
    </SimCard>
  );
}

// ───────────────────────── PIR ─────────────────────────
function PirSim() {
  const [moving, setMoving] = useState(false);
  const [dist, setDist] = useState(3);
  const [range, setRange] = useState(5);
  const [hold, setHold] = useState(5);
  const [s, setS] = useState<PirState>({ out: false, holdLeftMs: 0 });
  const inRange = moving && dist <= range;
  useEffect(() => {
    const id = window.setInterval(() => setS((prev) => pirStep(prev, inRange, hold * 1000, 100)), 100);
    return () => window.clearInterval(id);
  }, [inRange, hold]);
  const px = 40 + (dist / 9) * 250;
  return (
    <SimCard
      lead="The PIR sensor feels heat from people moving. Turn on Someone is moving, then stop: the output stays HIGH for the hold time before it falls."
      code={`if (digitalRead(PIR_PIN) == HIGH) {   // now: ${s.out ? "HIGH" : "LOW"}\n  // movement in the last few seconds\n}`}
      note="After power on the sensor needs 30 to 60 seconds to learn the room, and it only sees movement, not a person sitting still. Hold still and it forgets you."
    >
      <Figure label={`The PIR output is ${s.out ? "HIGH" : "LOW"}`}>
        <svg viewBox="0 0 320 110" aria-hidden className="mx-auto w-full max-w-lg">
          <rect x="6" y="30" width="30" height="50" rx="5" className="fill-green" />
          <circle cx="21" cy="55" r="9" className="fill-panel" />
          <path d={`M 40 55 L ${40 + (range / 9) * 250} 12 L ${40 + (range / 9) * 250} 98 Z`} className="fill-blue/12" />
          <circle cx={px} cy="58" r="10" className={moving ? "fill-red" : "fill-fg/30"} />
          <text x={px} y="84" textAnchor="middle" className="fill-muted text-[11px] font-bold">{dist} m</text>
          <circle cx="300" cy="20" r="8" className={s.out ? "fill-green" : "fill-fg/20"} />
        </svg>
      </Figure>
      <Switch label="Someone is moving" on={moving} onChange={setMoving} />
      <Range label="Distance to the person" value={dist} min={0} max={9} unit=" m" onChange={setDist} />
      <Range label="Range knob" value={range} min={3} max={7} unit=" m" onChange={setRange} hint="The module has a knob for this." />
      <Range label="Hold time knob" value={hold} min={3} max={30} unit=" s" onChange={setHold} hint="The module has a second knob for this." />
      <Stats items={[{ label: "OUT pin", value: <Level v={s.out ? "HIGH" : "LOW"} /> }, { label: "Movement seen", value: inRange ? "Yes" : moving ? "Too far away" : "No", tone: inRange ? "good" : undefined }, { label: "Hold time left", value: `${(s.holdLeftMs / 1000).toFixed(1)} s` }, { label: "Range", value: `${range} m` }]} />
    </SimCard>
  );
}

// ───────────────────────── DHT11 ─────────────────────────
function Dht11Sim() {
  const [temp, setTemp] = useState(27);
  const [hum, setHum] = useState(60);
  const [noisy, setNoisy] = useState(false);
  const clean = dht11Frame(temp, hum);
  const bytes = noisy ? [clean[0] ^ 1, ...clean.slice(1)] : clean;
  const valid = dht11Valid(bytes);
  const names = ["Humidity", "Humidity, decimal", "Temperature", "Temperature, decimal", "Check byte"];
  return (
    <SimCard
      lead="The DHT11 answers with five bytes on one wire. The last byte is a check: the sum of the first four. If it does not match, the reading was damaged on the way."
      code={`float t = dht.readTemperature();\nfloat h = dht.readHumidity();\nif (isnan(t) || isnan(h)) {   // ${valid ? "the check byte matched, so not now" : "the check byte did not match: this happens now"}\n  return;   // bad reading: wait 2 seconds and ask again\n}`}
      note="The DHT11 is accurate to about 2 °C and 5 %. Ask it at most once every 2 seconds."
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {bytes.map((b, i) => (
          <div key={i} className={cn("rounded-xl border px-2.5 py-2", i === 4 ? cn("col-span-2 sm:col-span-1", valid ? "border-green/50 bg-green/10" : "border-red/50 bg-red/10") : "border-line bg-bg2")}>
            <p className="text-[11px] font-medium leading-tight text-muted">{names[i]}</p>
            <p className="mt-0.5 font-mono text-[13px] tabular-nums">{bits8(b)}</p>
            <p className="text-sm font-bold tabular-nums">{b}</p>
          </div>
        ))}
      </div>
      <p className={cn("rounded-xl px-3.5 py-2.5 text-sm font-bold", valid ? "bg-green/12 text-green-t" : "bg-red/12 text-red-t")} role="status">
        {valid ? `Check byte matches. Reading accepted: ${clean[2]} °C and ${clean[0]} %.` : "Check byte does not match. Ignore this reading and ask again."}
      </p>
      <Range label="Temperature" value={temp} min={0} max={50} unit=" °C" onChange={setTemp} />
      <Range label="Humidity" value={hum} min={20} max={90} unit=" %" onChange={setHum} />
      <Switch label="Noisy wire" on={noisy} onChange={setNoisy} hint="Flips one bit on the way, like a loose jumper wire can." />
    </SimCard>
  );
}

// ───────────────────────── LDR ─────────────────────────
function LdrSim() {
  const [light, setLight] = useState(60);
  const [rises, setRises] = useState<"up" | "down">("up");
  const [limit, setLimit] = useState(1800);
  const v = ldrVolts(light, rises === "up");
  const a = adc12(v);
  const dark = rises === "up" ? a < limit : a > limit;
  return (
    <SimCard
      lead="The light sensor is a resistor that changes with light. The module turns that into a voltage, and the ESP32 turns the voltage into a number from 0 to 4095."
      code={`int value = analogRead(34);   // now: ${a}\nbool dark = value ${rises === "up" ? "<" : ">"} ${limit};   // now: ${dark}\ndigitalWrite(LAMP_PIN, dark ? HIGH : LOW);`}
      note="Which way the number moves depends on the module. Hold a hand over yours and watch the number before you write the rule."
    >
      <Figure label={`The ESP32 reads ${a} out of 4095`}>
        <svg viewBox="0 0 320 90" aria-hidden className="mx-auto w-full max-w-lg">
          <rect x="20" y="40" width="280" height="14" rx="7" className="fill-fg/10" />
          <rect x="20" y="40" width={(a / 4095) * 280} height="14" rx="7" className="fill-blue" />
          <line x1={20 + (limit / 4095) * 280} y1="28" x2={20 + (limit / 4095) * 280} y2="66" className="stroke-yellow" strokeWidth="3" />
          <text x={20 + (limit / 4095) * 280} y="82" textAnchor="middle" className="fill-muted text-[11px] font-bold">rule: {limit}</text>
          <text x="20" y="22" className="fill-muted text-[12px] font-bold">0</text>
          <text x="300" y="22" textAnchor="end" className="fill-muted text-[12px] font-bold">4095</text>
          <circle cx="160" cy="20" r="9" className={dark ? "fill-fg/40" : "fill-yellow"} />
        </svg>
      </Figure>
      <Range label="Light on the sensor" value={light} min={0} max={100} unit=" %" onChange={setLight} />
      <Choice label="This module's number" items={[{ id: "up", label: "Rises in bright light" }, { id: "down", label: "Falls in bright light" }]} value={rises} onChange={setRises} />
      <Range label="Your rule: the dividing number" value={limit} min={200} max={3900} step={50} onChange={setLimit} />
      <Stats items={[{ label: "Sensor resistance", value: formatOhms(ldrOhms(light)) }, { label: "Voltage at AO", value: `${v.toFixed(2)} V` }, { label: "analogRead gives", value: a }, { label: "Your rule says", value: dark ? "It is dark" : "It is bright", tone: dark ? "warn" : "good" }]} />
    </SimCard>
  );
}

// ───────────────────────── MQ-2 ─────────────────────────
function Mq2Sim() {
  const [level, setLevel] = useState(20);
  const [trip, setTrip] = useState(55);
  const ao = mq2Analog(level);
  const safe = ao <= 3.3;
  const cut = divider(ao, 10000, 20000);
  const d = mq2Digital(level, trip);
  return (
    <SimCard
      lead="The gas sensor warms a tiny heater and measures how the air changes its resistance. More smoke or gas gives a higher voltage on AO."
      code={`int raw = analogRead(34);   // through a 10 kΩ and 20 kΩ divider: ${adc12(cut)}\nbool alarm = digitalRead(DO_PIN) == LOW;   // now: ${d === "LOW" ? "LOW, over the screw setting" : "HIGH, below it"}`}
      note="AO can reach about 5 V, but an ESP32 pin only takes 3.3 V. Put a 10 kΩ and a 20 kΩ resistor in a divider before the ESP32. The sensor needs a few minutes to warm up, and it is a learning sensor, not a certified alarm."
    >
      <Figure label={`The module's analog pin shows ${ao} volts`}>
        <svg viewBox="0 0 320 90" aria-hidden className="mx-auto w-full max-w-lg">
          <rect x="20" y="40" width="280" height="14" rx="7" className="fill-fg/10" />
          <rect x="20" y="40" width={(ao / 5) * 280} height="14" rx="7" className={safe ? "fill-green" : "fill-red"} />
          <line x1={20 + (3.3 / 5) * 280} y1="28" x2={20 + (3.3 / 5) * 280} y2="66" className="stroke-fg" strokeWidth="2" strokeDasharray="3 3" />
          <text x={20 + (3.3 / 5) * 280} y="82" textAnchor="middle" className="fill-muted text-[11px] font-bold">ESP32 limit 3.3 V</text>
          <text x="20" y="22" className="fill-muted text-[12px] font-bold">0 V</text>
          <text x="300" y="22" textAnchor="end" className="fill-muted text-[12px] font-bold">5 V</text>
        </svg>
      </Figure>
      <Range label="Smoke or gas around the sensor" value={level} min={0} max={100} unit=" %" onChange={setLevel} />
      <Range label="Level screw" value={trip} min={5} max={95} unit=" %" onChange={setTrip} hint="Turn the screw on the module to change when DO trips." />
      <Stats items={[{ label: "AO from the module", value: `${ao.toFixed(2)} V` }, { label: "Safe for an ESP32 pin?", value: safe ? "Yes" : "No, needs a divider", tone: safe ? "good" : "bad" }, { label: "After the divider", value: `${cut.toFixed(2)} V` }, { label: "analogRead gives", value: adc12(cut) }, { label: "DO pin", value: <Level v={d} /> }]} />
    </SimCard>
  );
}

// ───────────────────────── relay ─────────────────────────
function RelaySim() {
  const [inHigh, setInHigh] = useState(false);
  const [kind, setKind] = useState<"low" | "high">("low");
  const on = relayEnergised(inHigh ? "HIGH" : "LOW", kind === "low");
  return (
    <SimCard
      lead="A relay is a switch that a small signal controls. When the coil is on it clicks the arm from NC over to NO, and the lamp on the other circuit lights."
      code={`pinMode(RELAY_IN, OUTPUT);\ndigitalWrite(RELAY_IN, ${kind === "low" ? "LOW" : "HIGH"});   // ${kind === "low" ? "this module switches ON when IN is LOW" : "this module switches ON when IN is HIGH"}`}
      note="In the lab, switch low-voltage loads only: 5 to 12 V DC and under 1 A. Never connect mains power to a relay."
    >
      <Figure label={`The relay is ${on ? "on" : "off"}`}>
        <svg viewBox="0 0 320 130" aria-hidden className="mx-auto w-full max-w-lg">
          <rect x="14" y="30" width="86" height="70" rx="10" className="fill-blue/80" />
          <circle cx="57" cy="65" r="14" className={on ? "fill-yellow" : "fill-fg/20"} />
          <text x="57" y="118" textAnchor="middle" className="fill-muted text-[11px] font-bold">coil</text>
          <circle cx="160" cy="95" r="5" className="fill-fg" />
          <circle cx="215" cy="42" r="5" className="fill-fg/50" />
          <circle cx="215" cy="95" r="5" className="fill-fg" />
          <text x="160" y="116" textAnchor="middle" className="fill-muted text-[11px] font-bold">COM</text>
          <text x="226" y="38" className="fill-muted text-[11px] font-bold">NC</text>
          <text x="226" y="112" className="fill-muted text-[11px] font-bold">NO</text>
          <line x1="160" y1="95" x2={on ? 215 : 211} y2={on ? 95 : 46} className="stroke-fg" strokeWidth="5" strokeLinecap="round" />
          <line x1="215" y1="95" x2="285" y2="95" className={on ? "stroke-green" : "stroke-fg/25"} strokeWidth="4" />
          <circle cx="295" cy="95" r="11" className={on ? "fill-yellow" : "fill-fg/15"} />
        </svg>
      </Figure>
      <Choice label="Your module" items={[{ id: "low", label: "On when IN is LOW" }, { id: "high", label: "On when IN is HIGH" }]} value={kind} onChange={setKind} />
      <Switch label="The ESP32 drives IN HIGH" on={inHigh} onChange={setInHigh} hint={inHigh ? "IN is HIGH" : "IN is LOW"} />
      <Stats items={[{ label: "IN pin", value: <Level v={inHigh ? "HIGH" : "LOW"} /> }, { label: "Coil", value: on ? "On, it clicks" : "Off", tone: on ? "good" : undefined }, { label: "COM is joined to", value: on ? "NO" : "NC" }, { label: "Lamp", value: on ? "Lit" : "Off" }]} />
    </SimCard>
  );
}

// ───────────────────────── buzzer ─────────────────────────
let audio: AudioContext | null = null;
function beep(ms: number) {
  try {
    const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const Ctx = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctx) return;
    audio ??= new Ctx();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = "square";
    o.frequency.value = 2700;
    g.gain.value = 0.03;
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + ms / 1000);
  } catch {
    /* no sound available: the picture still works */
  }
}

type Pattern = "three" | "long" | "closer";
function BuzzerSim() {
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState<Pattern>("three");
  const [dist, setDist] = useState(60);
  const [high, setHigh] = useState(false);
  useEffect(() => {
    if (!playing) {
      setHigh(false);
      return;
    }
    let alive = true;
    let timer = 0;
    const steps: [number, number][] = mode === "three" ? [[120, 120], [120, 120], [120, 700]] : mode === "long" ? [[900, 700]] : [[100, beepGapMs(dist)]];
    let i = 0;
    const next = () => {
      if (!alive) return;
      const [on, off] = steps[i % steps.length];
      setHigh(true);
      beep(on);
      timer = window.setTimeout(() => {
        setHigh(false);
        timer = window.setTimeout(() => {
          i++;
          next();
        }, off);
      }, on);
    };
    next();
    return () => {
      alive = false;
      window.clearTimeout(timer);
      setHigh(false);
    };
  }, [playing, mode, dist]);
  const gap = beepGapMs(dist);
  return (
    <SimCard
      lead="Your buzzer beeps at one fixed pitch whenever its pin is HIGH. The message is in the pattern: how many beeps, how long, how fast."
      code={mode === "closer" ? `int gap = map(cm, 10, 100, 80, 700);   // ${dist} cm gives a ${gap} ms pause\ndigitalWrite(BUZZER, HIGH); delay(100);\ndigitalWrite(BUZZER, LOW);  delay(gap);` : mode === "three" ? `for (int i = 0; i < 3; i++) {\n  digitalWrite(BUZZER, HIGH); delay(120);\n  digitalWrite(BUZZER, LOW);  delay(120);\n}\ndelay(700);` : `digitalWrite(BUZZER, HIGH); delay(900);\ndigitalWrite(BUZZER, LOW);  delay(700);`}
      note="The sound here is a stand-in made by your device, kept quiet. Your real buzzer is louder, at about 2 to 4 kHz. Keep each beep short: it draws more current than an LED."
    >
      <Figure label={`The buzzer pin is ${high ? "HIGH" : "LOW"}`}>
        <svg viewBox="0 0 320 90" aria-hidden className="mx-auto w-full max-w-lg">
          <circle cx="50" cy="45" r="24" className={high ? "fill-red" : "fill-fg/80"} />
          <circle cx="50" cy="45" r="7" className="fill-panel" />
          {high ? [34, 48, 62].map((r) => <path key={r} d={`M ${50 + r * 0.9} ${45 - r * 0.6} A ${r} ${r} 0 0 1 ${50 + r * 0.9} ${45 + r * 0.6}`} className="fill-none stroke-red" strokeWidth="3" strokeLinecap="round" opacity={1 - (r - 34) / 40} />) : null}
          <rect x="150" y="30" width="150" height="30" rx="6" className="fill-fg/8" />
          <rect x="150" y="30" width={high ? 150 : 0} height="30" rx="6" className="fill-red/70" />
          <text x="225" y="78" textAnchor="middle" className="fill-muted text-[11px] font-bold">pin {high ? "HIGH" : "LOW"}</text>
        </svg>
      </Figure>
      <Choice label="Pattern" items={[{ id: "three", label: "Three short beeps" }, { id: "long", label: "One long beep" }, { id: "closer", label: "Closer means faster" }]} value={mode} onChange={setMode} />
      {mode === "closer" ? <Range label="Distance to the object" value={dist} min={10} max={100} unit=" cm" onChange={setDist} hint={`The pause between beeps is ${gap} ms.`} /> : null}
      <Switch label="Play the pattern" on={playing} onChange={setPlaying} hint="Turns the sound on. Switch it off when you are done." />
    </SimCard>
  );
}

// ───────────────────────── keypad ─────────────────────────
const PIN = "4271";
function KeypadSim() {
  const [last, setLast] = useState<[number, number] | null>(null);
  const [typed, setTyped] = useState("");
  const [verdict, setVerdict] = useState<"" | "ok" | "no">("");
  const press = (r: number, c: number) => {
    const k = KEYPAD_LAYOUT[r][c];
    setLast([r, c]);
    if (k === "*") {
      setTyped("");
      setVerdict("");
    } else if (k === "#") {
      setVerdict(typed === PIN ? "ok" : "no");
      setTyped("");
    } else {
      setVerdict("");
      setTyped((x) => (x + k).slice(0, 8));
    }
  };
  return (
    <SimCard
      lead="The keypad has no chip. It is 16 switches wired as 4 rows and 4 columns. The ESP32 pulls one row LOW at a time and looks for which column goes LOW too."
      code={`char key = keypad.getKey();   // ${last ? `row ${last[0] + 1}, column ${last[1] + 1} gives '${KEYPAD_LAYOUT[last[0]][last[1]]}'` : "press a key"}\nif (key == '#') { /* check the PIN */ }`}
      note={`Try the PIN ${PIN}, then press #. Press * to clear. Wrong PINs should never reveal which digit was wrong.`}
    >
      <div className="mx-auto grid max-w-[16rem] grid-cols-4 gap-2" role="group" aria-label="Keypad">
        {KEYPAD_LAYOUT.map((row, r) =>
          row.map((k, c) => (
            <button key={k} type="button" onClick={() => press(r, c)} aria-label={`Key ${k}`} className={cn("h-12 cursor-pointer rounded-xl border text-lg font-black transition active:scale-95", last && last[0] === r && last[1] === c ? "border-blue bg-blue/15 text-blue-t" : "border-line bg-bg2 hover:border-blue/50")}>
              {k}
            </button>
          )),
        )}
      </div>
      <Stats items={[{ label: "Row driven LOW", value: last ? `R${last[0] + 1}` : "none" }, { label: "Column that went LOW", value: last ? `C${last[1] + 1}` : "none" }, { label: "Typed so far", value: typed ? "•".repeat(typed.length) : "nothing" }, { label: "Result", value: verdict === "ok" ? "Correct PIN" : verdict === "no" ? "Wrong PIN" : "Waiting", tone: verdict === "ok" ? "good" : verdict === "no" ? "bad" : undefined }]} />
    </SimCard>
  );
}

// ───────────────────────── RC522 ─────────────────────────
function Rc522Sim() {
  const [pick, setPick] = useState<string>("card");
  const [cm, setCm] = useState(2);
  const card = DEMO_CARDS.find((c) => c.id === pick) ?? DEMO_CARDS[0];
  const state = rfidRead(cm);
  const bytes = [...card.uid, uidCheck(card.uid)];
  const known = state === "reads" || state === "flaky";
  return (
    <SimCard
      lead="The reader powers the card with radio waves and reads the number stored in it. Bring the card closer and watch the reading appear."
      code={`if (mfrc522.PICC_IsNewCardPresent() && mfrc522.PICC_ReadCardSerial()) {\n  // number: ${known ? card.uid.map(hex).join(" ") : "no card in range"}\n}`}
      note="The reader runs on 3.3 V only. Plugging it into 5 V can destroy it. A card number is an ID, not a password: anyone can copy one, so pair it with a PIN for anything important."
    >
      <Figure label={`A ${card.label.toLowerCase()} ${cm} centimetres from the reader`}>
        <svg viewBox="0 0 320 120" aria-hidden className="mx-auto w-full max-w-lg">
          <rect x="20" y="64" width="150" height="46" rx="8" className="fill-blue" />
          <rect x="40" y="74" width="110" height="26" rx="5" className="fill-none stroke-white/70" strokeWidth="2" />
          <rect x="60" y={64 - (cm / 8) * 54 - 24} width="90" height="46" rx="8" className={state === "none" ? "fill-fg/25" : "fill-yellow"} />
          <text x="105" y={64 - (cm / 8) * 54 + 2} textAnchor="middle" className="fill-fg text-[11px] font-bold">{card.label}</text>
          {state !== "none" ? [0, 1, 2].map((i) => <path key={i} d={`M ${190 + i * 14} 70 q 8 ${-8} 0 ${-16}`} className="fill-none stroke-blue" strokeWidth="2" opacity={1 - i * 0.3} />) : null}
        </svg>
      </Figure>
      <Choice label="Tag" items={DEMO_CARDS.map((c) => ({ id: c.id, label: c.label }))} value={pick} onChange={setPick} />
      <Range label="Distance from the reader" value={cm} min={0} max={8} unit=" cm" onChange={setCm} hint="It reads at about 3 cm, and up to about 5 cm." />
      <Stats items={[{ label: "Reading", value: state === "reads" ? "Every time" : state === "flaky" ? "Comes and goes" : "Nothing", tone: state === "reads" ? "good" : state === "flaky" ? "warn" : undefined }, { label: "Card number", value: known ? <span className="font-mono text-[15px]">{card.uid.map(hex).join(" ")}</span> : "none" }, { label: "Check byte", value: known ? <span className="font-mono text-[15px]">{hex(bytes[4])}</span> : "none" }, { label: "Your list says", value: known ? (card.registered ? "Registered: open" : "Unknown: stay locked") : "Waiting", tone: known ? (card.registered ? "good" : "bad") : undefined }]} />
    </SimCard>
  );
}

// ───────────────────────── OLED ─────────────────────────
function OledSim() {
  const [text, setText] = useState("AURIX\nTemp 27 C\nHum 60 %");
  const [size, setSize] = useState<"1" | "2">("1");
  const [invert, setInvert] = useState(false);
  const s = size === "1" ? 1 : 2;
  const lines = oledLines(text, s);
  const code = `display.clearDisplay();\ndisplay.setTextSize(${s});\ndisplay.setTextColor(${invert ? "BLACK, WHITE" : "WHITE"});\ndisplay.setCursor(0, 0);\n${lines.map((l) => `display.println("${l.replace(/"/g, "'")}");`).join("\n")}\ndisplay.display();   // nothing shows until this line`;
  return (
    <SimCard lead="The screen is 128 by 64 pixels. Type some text and see how it fits. Size 1 holds 21 letters on 8 lines, size 2 holds 10 letters on 4 lines." code={code} note="The screen talks over two wires (SDA and SCL) at address 0x3C, and it shows nothing until display() runs.">
      <Figure label="A preview of the OLED screen">
        <svg viewBox="0 0 128 64" aria-hidden className="mx-auto w-full max-w-sm rounded-lg">
          <rect width="128" height="64" className={invert ? "fill-white" : "fill-black"} />
          {lines.map((l, i) => (
            <text key={i} x="1" y={(i + 1) * 8 * s - 1} fontFamily="ui-monospace, Menlo, monospace" fontSize={8 * s * 0.95} textLength={Math.min(l.length * 6 * s, 126)} lengthAdjust="spacingAndGlyphs" className={invert ? "fill-black" : "fill-white"}>
              {l}
            </text>
          ))}
        </svg>
      </Figure>
      <div>
        <label htmlFor="oled-text" className="mb-1 block text-sm font-bold">Text</label>
        <textarea id="oled-text" value={text} onChange={(e) => setText(e.target.value.slice(0, 120))} rows={3} className="field font-mono" />
      </div>
      <Choice label="Text size" items={[{ id: "1", label: "Size 1" }, { id: "2", label: "Size 2" }]} value={size} onChange={setSize} />
      <Switch label="Swap the colours" on={invert} onChange={setInvert} />
    </SimCard>
  );
}

// ───────────────────────── ESP32 ─────────────────────────
function Esp32Sim() {
  const [wait, setWait] = useState(500);
  const [run, setRun] = useState(true);
  const [on, setOn] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const start = useRef(0);
  useEffect(() => {
    if (!run) return;
    start.current = start.current || Date.now();
    const id = window.setInterval(() => {
      setOn((prev) => {
        const next = !prev;
        setLog((l) => [...l.slice(-5), `${String(Date.now() - start.current).padStart(6, " ")} ms  LED ${next ? "ON" : "OFF"}`]);
        return next;
      });
    }, wait);
    return () => window.clearInterval(id);
  }, [run, wait]);
  return (
    <SimCard
      lead="This is the first program everyone runs: blink the small LED on the board. The number in delay() decides how long each state lasts."
      code={`void loop() {\n  digitalWrite(2, HIGH);   // LED on\n  delay(${wait});\n  digitalWrite(2, LOW);    // LED off\n  delay(${wait});\n}`}
      note="While delay() waits, the board does nothing else. Later, use millis() so it can read sensors and blink at the same time."
    >
      <Figure label={`The board LED is ${on ? "on" : "off"}`}>
        <svg viewBox="0 0 320 110" aria-hidden className="mx-auto w-full max-w-lg">
          <rect x="30" y="20" width="260" height="70" rx="8" className="fill-fg/85" />
          <rect x="110" y="30" width="80" height="50" rx="4" className="fill-fg/40" />
          <rect x="268" y="42" width="30" height="26" rx="3" className="fill-fg/30" />
          <circle cx="215" cy="70" r="7" className={on ? "fill-blue" : "fill-fg/30"} />
          {on ? <circle cx="215" cy="70" r="15" className="fill-blue/30" /> : null}
          <text x="215" y="102" textAnchor="middle" className="fill-muted text-[11px] font-bold">GPIO 2</text>
        </svg>
      </Figure>
      <Range label="delay()" value={wait} min={100} max={1500} step={50} unit=" ms" onChange={setWait} />
      <Switch label="Program is running" on={run} onChange={setRun} />
      <div>
        <p className="mb-1.5 text-sm font-medium">Serial monitor</p>
        <pre className="min-h-[7.5rem] rounded-lg border border-line bg-code-surface p-3 font-mono text-[13px] leading-relaxed text-green-t" aria-live="off">
          {log.length ? log.join("\n") : "Waiting for the first line"}
        </pre>
      </div>
    </SimCard>
  );
}

// ───────────────────────── resistor, LED and button kit ─────────────────────────
const OHMS = [100, 220, 330, 470, 1000, 2200, 4700, 10000];
const LEDS: { id: string; label: string; vf: number }[] = [
  { id: "red", label: "Red", vf: 2.0 },
  { id: "yellow", label: "Yellow", vf: 2.1 },
  { id: "green", label: "Green", vf: 2.2 },
  { id: "blue", label: "Blue", vf: 3.0 },
];
const VERDICT = { off: ["It stays off", "bad"], dim: ["Dim", "warn"], good: ["Good brightness", "good"], high: ["Too much current: it can burn out", "bad"] } as const;
function BasicKitSim() {
  const [ohms, setOhms] = useState(220);
  const [led, setLed] = useState("red");
  const vf = LEDS.find((l) => l.id === led)?.vf ?? 2;
  const mA = ledCurrentMa(3.3, vf, ohms);
  const [word, tone] = VERDICT[ledVerdict(mA)];
  const bands = resistorBands(ohms);
  return (
    <SimCard
      lead="Every LED needs a resistor in series, or it takes too much current and burns out. Pick a resistor and read its coloured bands, then see how bright the LED gets."
      code={`// 3.3 V supply, ${led} LED drops about ${vf} V\n// current = (3.3 - ${vf}) / ${ohms} = ${mA} mA\nconst int LED_PIN = 4;   // resistor between the pin and the LED`}
      note="An ESP32 pin should give no more than about 12 mA. Most LEDs are bright enough at 2 to 10 mA, so 220 Ω to 470 Ω is a safe choice for red, yellow and green."
    >
      <Figure label={`A ${formatOhms(ohms)} resistor`}>
        <svg viewBox="0 0 320 90" aria-hidden className="mx-auto w-full max-w-lg">
          <line x1="10" y1="45" x2="310" y2="45" className="stroke-fg/50" strokeWidth="4" />
          <rect x="80" y="22" width="160" height="46" rx="22" fill="#d9c9a3" />
          {bands.map((b, i) => (
            <rect key={i} x={106 + i * 30 + (i === 3 ? 14 : 0)} y="22" width="13" height="46" fill={BAND_HEX[b]} stroke="#0003" strokeWidth="0.5" />
          ))}
        </svg>
      </Figure>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {bands.map((b, i) => (
          <span key={i} className="inline-flex items-center gap-1.5 font-bold">
            <span className="h-3.5 w-3.5 rounded-full border border-line" style={{ background: BAND_HEX[b] }} />
            {b}
          </span>
        ))}
      </div>
      <Choice label="Resistor" items={OHMS.map((o) => ({ id: String(o), label: formatOhms(o) }))} value={String(ohms)} onChange={(v) => setOhms(Number(v))} />
      <Choice label="LED colour" items={LEDS.map((l) => ({ id: l.id, label: l.label }))} value={led} onChange={setLed} />
      <Stats items={[{ label: "Current", value: `${mA} mA` }, { label: "LED", value: word, tone }, { label: "Drop across the LED", value: `${vf} V` }, { label: "Supply", value: "3.3 V" }]} />
    </SimCard>
  );
}

// ───────────────────────── breadboard ─────────────────────────
const ROWS: BreadboardRow[] = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
const COLS = 30;
type Pick = { kind: "main"; col: number; row: BreadboardRow } | { kind: "rail"; rail: "top+" | "top-" | "bottom+" | "bottom-" };
function BreadboardSim() {
  const [pick, setPick] = useState<Pick>({ kind: "main", col: 8, row: "c" });
  const net = breadboardNet(pick);
  const ry = (r: BreadboardRow) => 44 + ROWS.indexOf(r) * 11 + (ROWS.indexOf(r) >= 5 ? 14 : 0);
  const rails: { id: "top+" | "top-" | "bottom+" | "bottom-"; y: number }[] = [{ id: "top+", y: 8 }, { id: "top-", y: 19 }, { id: "bottom+", y: 160 }, { id: "bottom-", y: 171 }];
  const label = pick.kind === "main" ? `column ${pick.col}, row ${pick.row}` : `the ${pick.rail.startsWith("top") ? "top" : "bottom"} ${pick.rail.endsWith("+") ? "red (+)" : "blue (−)"} rail`;
  return (
    <SimCard lead="Holes in the same strip are joined by metal underneath. Tap any hole and the joined holes light up. Plug two parts into the same strip and they are connected." note="The long rails along the edges run the whole length: use them for 3V3 and GND. The gap in the middle splits each column in two, so the two halves are not joined.">
      <Figure label={`Holes joined to ${label}`}>
        <svg viewBox="0 0 380 186" aria-hidden="true" className="mx-auto w-full max-w-xl">
          <rect x="2" y="2" width="376" height="182" rx="10" fill="#efe9da" stroke="#0002" />
          <rect x="4" y="86" width="372" height="8" className="fill-fg/10" />
          {rails.map((r) =>
            Array.from({ length: 25 }, (_, i) => {
              const sel = breadboardNet({ kind: "rail", rail: r.id }) === net;
              return <circle key={`${r.id}${i}`} cx={22 + i * 14 + Math.floor(i / 5) * 4} cy={r.y} r={3.2} onClick={() => setPick({ kind: "rail", rail: r.id })} className={cn("cursor-pointer", sel ? (r.id.endsWith("+") ? "fill-red" : "fill-blue") : "fill-fg/45")} />;
            }),
          )}
          <text x="6" y="12" className="fill-red text-[8px] font-black">+</text>
          <text x="6" y="23" className="fill-blue text-[8px] font-black">−</text>
          {ROWS.map((row) =>
            Array.from({ length: COLS }, (_, i) => {
              const col = i + 1;
              const sel = breadboardNet({ kind: "main", col, row }) === net;
              return <circle key={`${row}${col}`} cx={14 + i * 12} cy={ry(row) + 4} r={sel ? 4 : 3.2} onClick={() => setPick({ kind: "main", col, row })} className={cn("cursor-pointer transition", sel ? "fill-blue" : "fill-fg/45")} />;
            }),
          )}
        </svg>
      </Figure>
      {pick.kind === "main" ? (
        <>
          <Range label="Column" value={pick.col} min={1} max={COLS} onChange={(v) => setPick({ kind: "main", col: v, row: pick.row })} />
          <Choice label="Row" items={ROWS.map((r) => ({ id: r, label: r }))} value={pick.row} onChange={(v) => setPick({ kind: "main", col: pick.col, row: v })} />
        </>
      ) : (
        <button type="button" onClick={() => setPick({ kind: "main", col: 8, row: "c" })} className="min-h-11 cursor-pointer whitespace-nowrap rounded-lg border border-line px-4 text-sm font-medium text-soft hover:bg-paper-3">
          Reset hole selection
        </button>
      )}
      <Stats items={[{ label: "You picked", value: label }, { label: "Joined holes", value: pick.kind === "main" ? "5 in this strip" : "25 along the rail" }]} />
    </SimCard>
  );
}

// ───────────────────────── which parts have one ─────────────────────────
const SIMS: Partial<Record<PartId, ComponentType>> = {
  esp32: Esp32Sim,
  breadboard: BreadboardSim,
  hcsr04: UltrasonicSim,
  "ir-obstacle": IrSim,
  sg90: ServoSim,
  buzzer: BuzzerSim,
  rc522: Rc522Sim,
  keypad4x4: KeypadSim,
  pir: PirSim,
  dht11: Dht11Sim,
  ldr: LdrSim,
  mq2: Mq2Sim,
  relay: RelaySim,
  oled: OledSim,
  "basic-kit": BasicKitSim,
};

export const hasSim = (id: PartId): boolean => id in SIMS;

export function Simulator({ partId }: { partId: PartId }) {
  const Sim = SIMS[partId];
  return Sim ? <Sim /> : null;
}
