import test from "node:test";
import {readFileSync} from "node:fs";
import {pixelRatio, releaseCanvas} from "../src/flow/shared/renderBudget.js";
import {FlowerInvitation} from "../src/flow/shared/flowerInvitation.js";
import {FlowAtlas, markFlower} from "../src/flow/atlas/atlas.js";
import assert from "node:assert/strict";
import {project, under, mercator, latitude, blend, cameraProgress, coversView, framePlacement} from "../src/flow/shared/geometry.js";
import {FlowBasemap, NavigationChart} from "../src/flow/atlas/FlowBasemap.js";
import {AFTERGLOW, envelope, releaseWave, RippleField} from "../src/flow/flowers/ripples.js";
import {openingPose} from "../src/flow/cover/landing.js";
import {flowerFront, frontsAt, openingFlowers} from "../src/flow/cover/coverFlowers.js";
import {WetPaper} from "../src/flow/flowers/wetPaper.js";
import {PetalCurrent} from "../src/flow/flowers/petalCurrent.js";
import {arrivalScore, nationalMarks, OverviewReveal} from "../src/flow/atlas/overview.js";
import {cityFlowers} from "../src/flow/flowers/cityFlowers.js";
import {allForms, forms, plateURL, profileURL} from "../src/flow/flowers/flowerForms.js";
import {meadowFlowers, MemoryBeds} from "../src/flow/atlas/memoryBeds.js";
import {GardenSelection} from "../src/flow/garden/gardenSelection.js";
import {gardenPositions, gardenStands} from "../src/flow/garden/standingGarden.js";
import {eventsForPlace} from "../src/flow/garden/gardenEvents.js";
import {windImpulse, settleStem, displacedCrown} from "../src/flow/garden/gardenBreeze.js";
import {petalBreath, rhythmFor} from "../src/flow/flowers/petalLight.js";
import {chartLabelInLanguage, flowHash, readFlowRoute, nextMapLevel, WheelGesture} from "../src/flow/atlas/levels.js";
import {CITIES, PLACES} from "../src/flow/atlas/places.js";
import extraPlaces from "../src/flow/atlas/extraPlaces.json" with {type:"json"};
import flowPacks from "../src/flow/atlas/place-packs.json" with {type:"json"};
import {gunzipSync} from "node:zlib";
import {createHash} from "node:crypto";

test("cover flower fronts grow continuously, overlap in time and dissolve before restarting", () => {
  const active = [.015, .8, 2, 3.5, 5, 6.5, 7.7].map(flowerFront);
  assert.ok(active[0].radius < .04);
  assert.ok(active.every(wave => wave.opacity > 0));
  assert.ok(active.every((wave, i) => i === 0 || wave.radius > active[i - 1].radius));
  assert.ok(active[0].opacity < active[2].opacity && active.at(-1).opacity < .01);
  assert.equal(flowerFront(-1), null);
  assert.ok(active.slice(2).every((wave, i) => wave.opacity < active[i + 1].opacity));
  assert.equal(flowerFront(7.8), null);
  const bloom = {delay:0, angle:0};
  const train = frontsAt(bloom, 6.2);
  assert.equal(train.length, 3);
  assert.ok(train[0].radius > train[1].radius && train[1].radius > train[2].radius);
});

test("the top-down opening has staggered, different-sized flowers on both sides at phone and desktop widths", () => {
  for (const [w, h] of [[390, 540], [1440, 550]]) {
    const bed = openingFlowers(w, h);
    const left = bed.filter(b => b.x < w / 2), right = bed.filter(b => b.x > w / 2);
    assert.ok(Math.abs(Math.min(...left.map(b => b.delay)) - Math.min(...right.map(b => b.delay))) < .15);
    for (const side of [left, right]) {
      const inward = side.slice().sort((a,b) => Math.abs(w/2-b.x) - Math.abs(w/2-a.x));
      assert.ok(inward.slice(1).every((b,i) => b.delay >= inward[i].delay));
      assert.ok(frontsAt(inward[0], 1.6).length && !frontsAt(inward.at(-1), 1.6).length);
      assert.ok(new Set(side.map(b => b.type)).size >= 5);
      assert.ok(Math.max(...side.map(b => b.radius)) > 2 * Math.min(...side.map(b => b.radius)));
      assert.ok(Math.max(...side.map(b => b.delay)) - Math.min(...side.map(b => b.delay)) > 1);
      assert.ok(side.every(b => b.y >= 0 && b.y < h));
    }
  }
});

test("all eighteen national marks have their own sourced bilingual flower, distinct drawing and opening", () => {
  const ids=nationalMarks.map(mark=>mark.id).sort();
  assert.deepEqual(Object.keys(forms).sort(),ids);
  assert.deepEqual(Object.keys(cityFlowers).sort(),ids);
  assert.deepEqual(openingFlowers(1280,760).map(b=>b.type).sort(),ids);
  for (const flower of Object.values(cityFlowers)) {
    for (const pair of [flower.name,flower.reason,flower.source]) {
      assert.match(pair[0],/\p{Script=Han}/u); assert.doesNotMatch(pair[1],/\p{Script=Han}/u);
      assert.ok(pair[1].trim().length);
    }
    assert.equal(new URL(flower.url).protocol,"https:");
  }
  assert.equal(new Set(ids.map(id=>cityFlowers[id].name[0])).size,18);
  assert.equal(new Set(ids.map(id=>JSON.stringify([forms[id].whorls,forms[id].florets]))).size,18);
  assert.equal(cityFlowers.nanjing.name[0],"紫金草");
  for (const [city, counts] of Object.entries({
    nanjing: [4], dunhuang: [8, 8], xining: [3, 3], lhasa: [8],
    wuhan: [5], haikou: [3], harbin: [4], kunming: [5],
  })) {
    assert.deepEqual(forms[city].whorls.map(layer => layer.petals), counts, city);
  }
  for (const city of ["quanzhou", "harbin", "kunming"]) assert.ok(forms[city].florets.length > 1, city);
});

test("a drag displaces pigment in petal coordinates and adds stronger waves near its path", () => {
  const blooms = [0, 90, 400].map(x => ({x, y: 0, radius: 85, angle: Math.PI / 2, delay: 0}));
  const fast = new PetalCurrent(blooms), slow = new PetalCurrent(blooms);
  assert.ok(fast.hover({x: 29, y: 0}, 1));
  assert.ok(fast.states[0].targetY < 0 && fast.states[0].energy === 0);
  assert.deepEqual(fast.fronts(0, 1), []);
  for (const [current, seconds] of [[fast, .06], [slow, .8]]) {
    current.pull({x: -25, y: 8}, {x: 42, y: 8}, seconds, 1);
    current.advance(.12, 1.12);
  }
  const [near, beside, far] = fast.states;
  assert.ok(near.y < -.25, "a rightward pull moves along the rotated flower's negative local y axis");
  assert.ok(near.energy > beside.energy && beside.energy > 0 && far.energy === 0);
  assert.ok(fast.fronts(0, 1.4)[0].opacity > slow.fronts(0, 1.4)[0].opacity);
  assert.ok(fast.fronts(1, 1.4)[0].radius < fast.fronts(0, 1.4)[0].radius);
  assert.deepEqual(fast.fronts(2, 1.4), []);
  const crossing = new PetalCurrent(blooms);
  crossing.pull({x: -250, y: 0}, {x: 250, y: 0}, .05, 2);
  assert.ok(crossing.fronts(0, 2.4).length && crossing.states[0].targetX === 0);
});

test("a released gradient and its travelling fronts settle independently before a new stroke", () => {
  const current = new PetalCurrent([{x: 0, y: 0, radius: 85, angle: 0}]);
  const state = current.states[0];
  current.pull({x: -12, y: 6}, {x: 38, y: 6}, .08, 1);
  current.advance(.25, 1.25);
  const held = state.x;
  current.release();
  current.advance(.2, 1.45);
  assert.ok(held > state.x && state.x > 0);
  assert.ok(current.fronts(0, 1.65)[0].radius > current.fronts(0, 1.45)[0].radius);
  for (let i = 0; i < 120; i++) current.advance(.05, 1.5 + .05 * i);
  assert.ok(Math.hypot(state.x, state.y) < .001 && state.energy < .001);
  assert.deepEqual(state.waves, []);
  current.pull({x: 12, y: 0}, {x: -38, y: 0}, .08, 8);
  current.advance(.2, 8.2);
  assert.ok(state.x < 0 && current.fronts(0, 8.3).length === 1);
});

// Synthetic circular plates keep the water solver test independent of Canvas.
const maskSize=32;
const testPlate={outline:new Float32Array(128).fill(.84),reserve:Uint8Array.from({length:maskSize**2},(_,i)=>{
  const r=Math.hypot((i%maskSize+.5)*2/maskSize-1,(Math.floor(i/maskSize)+.5)*2/maskSize-1);
  return r<.67 ? 255 : 0;
})};
const testPlates={nanjing:testPlate, xining:testPlate};
test("wet dye builds only where different flowers meet, then diffuses and dries gradually", () => {
  const a = {x:58, y:82, radius:62, type:"nanjing", angle:0};
  const b = {x:143, y:82, radius:62, type:"xining", angle:Math.PI};
  const paper = new WetPaper(200, 160, [a, b], testPlates);
  const reversed = new WetPaper(200, 160, [b, a], testPlates);
  const touching = [.85, .9, 1.0].map(radius => ({radius, progress:.4, wetness:1}));
  const distant = [{radius:.03, progress:.01, wetness:1}];
  const amount = field => field.wet.reduce((total, value, i) => total + (i % 4 === 3 ? value : 0), 0);
  for (let n = 0; n < 10; n++) paper.step([touching, []], .05);
  for (let n = 0; n < 10; n++) paper.step([distant, distant], .05);
  assert.equal(amount(paper), 0);
  paper.step([touching, touching], .05);
  const first = amount(paper);
  assert.ok(first > 0);
  for (let n = 1; n < 20; n++) paper.step([touching, touching], .05);
  const pool = amount(paper);
  assert.ok(pool > first * 4);
  assert.ok(paper.erosion.some((v,i)=>i%4===3 && v>30));
  assert.ok(paper.pixels.every((v,i)=>i%4!==3 || paper.free[i>>2]>0 || v===0));
  assert.ok(paper.erosion.every((v,i)=>i%4!==3 || (paper.free[i>>2]>0 && paper.rim[i>>2]>0) || v===0));
  for (let n = 0; n < 20; n++) reversed.step([touching, touching], .05);
  const channelError = paper.pixels.reduce((max, value, i) => Math.max(max, Math.abs(value - reversed.pixels[i])), 0);
  assert.ok(channelError <= 1);
  const fresh = paper.wet.slice();
  for (let n = 0; n < 12; n++) paper.step([[], []], .05);
  const tail = amount(paper);
  assert.ok(tail > pool * .4 && tail < pool);
  assert.ok(paper.wet.some((v, i) => i % 4 === 3 && v > fresh[i] + .001));
  paper.clear();
  assert.equal(amount(paper), 0);
});

test("one gesture follows a chosen branch through three map stops, a held prelude and the garden", () => {
  const opening = {level:"opening"}, country = {level:"country"};
  assert.deepEqual(nextMapLevel(opening, true), country);
  assert.deepEqual(nextMapLevel(country, false), opening);
  assert.equal(nextMapLevel(country, true), null);
  for (const mark of nationalMarks) {
    const city = nextMapLevel(country, true, mark);
    assert.deepEqual(city, {level:"city", city:mark.city});
    assert.equal(nextMapLevel(country, true, null), null);
    assert.deepEqual(nextMapLevel(city, false), country);
    assert.equal(nextMapLevel(city, true, mark), null);
    assert.equal(nextMapLevel(city, true), null);
    for (const [id, data] of Object.entries(PLACES)) {
      const place = nextMapLevel(city, true, {site:id});
      if (data.city !== mark.city) { assert.equal(place, null); continue; }
      assert.deepEqual(place, {level:"place", city:mark.city, place:id});
      assert.equal(nextMapLevel(city, true, {site:id,members:[id,"neighbour"]}),null);
      const garden = {level:"garden", city:mark.city, place:id};
      const prelude = {...place, level:"arrival"};
      assert.equal(nextMapLevel(place, true), null);
      assert.deepEqual(nextMapLevel(place, true, {site:id}), prelude);
      const other = CITIES[mark.city].places.find(s=>s!==id);
      assert.deepEqual(nextMapLevel(place,true,{site:other}),{level:"place",city:mark.city,place:other});
      assert.deepEqual(nextMapLevel(prelude, true), garden);
      assert.deepEqual(nextMapLevel(garden, false), prelude);
      assert.deepEqual(nextMapLevel(prelude, false), place);
      for (const stop of [place,prelude,garden]) assert.deepEqual(readFlowRoute(flowHash(stop)),stop);
      assert.deepEqual(nextMapLevel(place, false), city);
    }
  }
});

test("a sustained trackpad tail takes one step and a deliberate reversal can interrupt it", () => {
  const wheel = new WheelGesture();
  assert.equal(wheel.consume(2, 0), false);
  assert.equal(wheel.consume(8, 12), true);
  for (let now = 25; now < 800; now += 30) assert.equal(wheel.consume(4, now), false);
  assert.equal(wheel.consume(-100, 802), true);
  assert.equal(wheel.consume(-42, 828), false);
  assert.equal(wheel.consume(-26, 1100), true);
  assert.equal(wheel.consume(100, 1110), true);
  for (const time of [1220, 1440, 1780, 1950]) assert.equal(wheel.consume(8,time), false);
  assert.equal(wheel.consume(90,2200), true);
});

test("street labels stay in the chosen language even when a vector tile lacks a translation", () => {
  assert.equal(chartLabelInLanguage("水西门大街", "en"), false);
  assert.equal(chartLabelInLanguage("Shuiximen Avenue", "en"), true);
  assert.equal(chartLabelInLanguage("水西门大街", "zh-CN"), true);
  assert.equal(chartLabelInLanguage("Shuiximen Avenue", "zh-CN"), false);
  for (const language of ["en", "zh-CN"])
    assert.equal(chartLabelInLanguage("水西门 Shuiximen", language), false);
});

test(
    "scrolling the cover in either direction recovers the same title, paper and map registration", () => {
      const start = openingPose(0), middle = openingPose(.46), end = openingPose(1);
      assert.equal(start.title, 1);
      assert.equal(start.wash, 1);
      assert.ok(start.scale < .6 && start.scale < middle.scale && middle.scale < end.scale);
      assert.ok(middle.title > 0 && middle.title < 1 && middle.drift < start.drift);
      assert.equal(end.title, 0);
      assert.equal(end.wash, 0);
      assert.equal(end.drift, 0);
      assert.equal(end.scale, 1);
      assert.deepEqual(openingPose(-1), start);
      assert.deepEqual(openingPose(2), end);
      for (const p of [0, .25, .5, .75, 1]) {
        const still = openingPose(p, true);
        assert.equal(still.title, openingPose(p).title);
        assert.equal(still.lift, 0);
        assert.equal(still.drift, 0);
        assert.equal(still.scale, 1);
      }
    });

test("eighteen city flowers open local collections across the country", () => {
  assert.equal(nationalMarks.length, 18);
  assert.equal(new Set(nationalMarks.map(mark => mark.id)).size, 18);
  const destinations = nationalMarks.filter(mark => mark.city);
  assert.deepEqual(destinations.map(mark => mark.id).sort(), Object.keys(CITIES).sort());
  assert.equal(Object.keys(PLACES).length,137);
  for (const mark of destinations) {
    assert.deepEqual(mark.center,CITIES[mark.city].markCenter ?? PLACES[mark.site].center);
    assert.ok(CITIES[mark.city].places.length>=4);
  }
  const x=destinations.map(m=>m.center[0]), y=destinations.map(m=>m.center[1]);
  assert.ok(Math.max(...x) - Math.min(...x) > 45 && Math.max(...y) - Math.min(...y) > 24);
});

test("the additional gardens have maps from region to street and independent local records", async () => {
  const map=Object.create(FlowBasemap.prototype);
  for (const [id,place] of Object.entries(extraPlaces)) {
    const [lon, lat]=place.center;
    for (const z of [8,10,12,13,14]) {
      const k=2**z/360;
      assert.ok(map.tileAt(z,Math.floor((lon+180)*k),Math.floor((180-mercator(lat))*k)),id+" z"+z);
    }
    const {memories}=await PLACES[id].loadCollection();
    assert.ok(memories.every(m=>m.id.startsWith(id+"-") && m.body.length===2 && m.sourceUrl));
  }
  for (const [mask,file] of Object.values(flowPacks)) {
    const bytes=readFileSync(new URL("../public/assets/atlas-vectors/"+file,import.meta.url));
    assert.ok(file.includes(createHash("sha256").update(bytes).digest("hex").slice(0,12)));
    const slots=Object.keys(JSON.parse(gunzipSync(bytes)));
    assert.equal(slots.reduce((bits,slot)=>bits | (1<<Number(slot)),0),mask);
  }
});

test("flow atlas keeps geographic anchors registered through zoom and its reverse", () => {
  const country = {x : 104.8, y : mercator(36), span : 90};
  const site = {x : 118.733, y : mercator(32.031), span : .055};
  const point = [ 118.731, 32.032 ];
  for (const [w, h] of [[ 1440, 800 ], [ 390, 740 ]]) {
    for (const t of [0, .2, .5, .8, 1]) {
      const camera = blend(country, site, t);
      const forward = project(camera, w, h, point);
      const reverse = project(blend(site, country, 1 - t), w, h, point);
      const [lon, my] = under(camera, w, h, ...forward);
      assert.ok(Math.abs(forward[0] - reverse[0]) < 1e-6 && Math.abs(forward[1] - reverse[1]) < 1e-6);
      assert.ok(Math.abs(lon - point[0]) < 1e-9 && Math.abs(latitude(my) - point[1]) < 1e-9);
    }
  }
});

test(
    "a stalled high-resolution chart never leaves uncovered ground during a flight or a pinch reversal",
    () => {
      const overview = Object.create(NavigationChart.prototype);
      overview.canvas = {style : {}};
      overview.ctx = {setTransform() {}};
      overview.map = {draw : () => ({level : 6, labels : []})};
      const city = {x : 118.73, y : mercator(32), span : .78},
            nation = {x : 104.8, y : mercator(36), span : 90};
      for (const [w, h] of [[ 1280, 800 ], [ 390, 740 ]]) {
        const k = w / city.span,
              detailed = {camera : city, width : w * 1.2, height : h * 1.2, k, level : 11, labels : []};
        for (const t of [0, .05, .2, .6, 1, .72, .3, .02, 0]) {
          const view = blend(city, nation, t), at = framePlacement(detailed, view, w, h);
          const original = {frame : detailed, scale : at.s, x : at.x, y : at.y};
          const shot = overview.select(original, view, w, h, "zh-CN");
          assert.ok(coversView(shot.frame, {s : shot.scale, x : shot.x, y : shot.y}, w, h));
          assert.ok(Array.isArray(shot.frame.labels));
          if (t > .2)
            assert.notEqual(shot.frame, detailed);
          if (!t)
            assert.equal(shot.frame, detailed);
        }
      }
    });

test("each hovered location leaves its own fading water front while the next is active", () => {
  const first = {key : "nanjing", start : 0, left : null};
  const next = {key : "beijing", start : 520, left : null};
  const waves = [ first, next ];
  releaseWave(waves, "nanjing", 520);
  releaseWave(waves, "nanjing", 620);
  assert.equal(first.left, 520);
  assert.equal(next.left, null);
  assert.equal(envelope(first, 520), 1);
  assert.ok(envelope(first, 1520) > envelope(first, 2520));
  assert.ok(envelope(first, 2520) > 0);
  assert.equal(envelope(next, 2520), 1);
  assert.equal(envelope(first, 520 + AFTERGLOW), 0);
  assert.equal(envelope(next, 520, true), 1);
});

function recordingPaper() {
  return {
    fills : new Map(),
    lines : new Map(),
    saves : 0,
    save() {
      this.saves++;
    },
    restore() {
      this.saves--;
    },
    translate() {},
    scale() {},
    fillRect() {
      this.fills.set("background", this.fillStyle);
    },
    fill(feature) {
      this.fills.set(feature, this.fillStyle);
    },
    stroke(feature) {
      this.lines.set(feature, this.strokeStyle);
    }
  };
}
function assertPale(fills) {
  for (const hex of fills.values()) {
    const rgb = [ 1, 3, 5 ].map(at => parseInt(hex.slice(at, at + 2), 16));
    assert.ok(Math.min(...rgb) >= 220 && Math.max(...rgb) - Math.min(...rgb) <= 24, hex);
  }
}

test("both the national overview and its detailed contours draw on the original light paper", () => {
  const paths = Object.fromEntries([ "land", "focus", "province", "river" ].map(name => [name, name]));
  const map = Object.create(FlowBasemap.prototype);
  map.overview = {paths : {land : "land", focus : "focus"}};
  map.resource = () => ({});
  map.paths = () => ({paths});
  for (const generalize of [false, true]) {
    map.generalizeNational = generalize;
    const ctx = recordingPaper();
    map.drawNational(ctx, {x : 105, y : 38}, 900, 600, 11, true);
    assertPale(ctx.fills);
    assert.equal(ctx.fills.get("focus"), "#faf8f0");
    assert.equal(ctx.fills.get("background"), "#f3f5f2");
    assert.ok(ctx.lines.has("focus"));
    assert.equal(ctx.lines.has("river"), !generalize);
    assert.equal(ctx.saves, 0);
  }
});

test("city, street and building tiles share the same feature fills in both zoom directions", () => {
  const names = [
    "built", "sand", "farm", "park", "wood", "water", "building", "path", "lane", "road", "artery", "rail"
  ];
  const paths = Object.fromEntries(names.map(name => [name, name]));
  let prior;
  for (const level of [6, 10, 13, 14, 13, 10, 6]) {
    const ctx = recordingPaper();
    FlowBasemap.prototype.drawTile(ctx, paths, .16, 655, level);
    assertPale(ctx.fills);
    for (const [feature, color] of Object.entries(
             {water : "#e2f0ef", park : "#f1f5e6", building : "#f2eef2", background : "#faf8f0"}))
      assert.equal(ctx.fills.get(feature), color);
    if (prior)
      assert.deepEqual(ctx.fills, prior);
    prior = ctx.fills;
    assert.ok(ctx.lines.has("road") && ctx.lines.has("artery"));
    assert.equal(ctx.lines.has("building"), level >= 13);
  }
});

test("each city keeps one species across its sites, with distinct overhead, front and side artwork", () => {
  const drawings = new Set();
  for (const mark of nationalMarks) {
    assert.equal(markFlower(mark), mark.id);
    assert.ok(allForms[mark.id]);
    const source = readFileSync(new URL("../public/" + plateURL(mark.id), import.meta.url), "utf8");
    assert.match(source, /<g id="blossom">/);
    for (const view of ["front","side"]) {
      const svg = readFileSync(new URL("../public/" + profileURL(mark.id, view), import.meta.url), "utf8");
      assert.match(svg, /viewBox="0 0 160 144"/);
      assert.match(svg, /<radialGradient/);
      assert.ok(svg.includes("translate(80 126)") || svg.includes("M80 126"));
      assert.doesNotMatch(svg, /NaN|undefined|<image[ >]/);
      drawings.add(svg.split("</defs>").at(-1));
    }
  }
  assert.equal(drawings.size, 36);
  for (const [id, {city}] of Object.entries(PLACES)) {
    assert.equal(markFlower({site:id, city, members:[id]}), city);
    assert.equal(markFlower({site:id, city, members:[id, "neighbour"]}), city);
  }
});

test("city maps and interrupted zooms keep neighbourhood beds closed until a place landing", () => {
  const atlas = Object.assign(Object.create(FlowAtlas.prototype), {
    w:390, h:740, root:{}, route:{level:"country"}, quiet:{matches:false},
    overviewReveal:{stop(){}}, beds:{place(city) { this.city = city; }},
    closeNearby(){}, unhover(){}, resize(){}, invalidate(){},
  });
  atlas.view = atlas.fit(atlas.route);
  const land = () => {
    atlas.view = atlas.flight.to;
    atlas.flight = null;
    atlas.updateMemoryBeds();
  };
  for (const [city, {places}] of Object.entries(CITIES)) {
    const cityMap = {level:"city", city};
    const place = {level:"place", city, place:places[0]};
    atlas.show(cityMap, {immediate:true});
    assert.equal(atlas.beds.city, null);
    atlas.show(place);
    assert.equal(atlas.beds.city, null);
    atlas.show(cityMap);
    land();
    assert.equal(atlas.beds.city, null);
    atlas.show(place);
    land();
    assert.equal(atlas.beds.city, city);
    atlas.show({...place, place:places[1]});
    assert.equal(atlas.beds.city, city);
    atlas.show(cityMap);
    assert.equal(atlas.beds.city, null);
  }
  const place = {level:"place", city:"qingdao", place:"zhanqiao"};
  atlas.show(place, {immediate:true});
  assert.equal(atlas.beds.city, place.city);
  atlas.show({level:"country"});
  assert.equal(atlas.beds.city, null);
});

test("opening a card holds the atlas, flower beds and ripples until the same place is visible again", t => {
  const queued = new Set([1,2,3]);
  let next = 3;
  const globals = {
    document:{hidden:false},
    requestAnimationFrame() { queued.add(++next); return next; },
    cancelAnimationFrame(id) { queued.delete(id); }
  };
  for (const [key,value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(() => old ? Object.defineProperty(globalThis,key,old) : delete globalThis[key]);
  }
  const beds = Object.assign(Object.create(MemoryBeds.prototype), {city:"qingdao",frame:1});
  const ripples = Object.assign(Object.create(RippleField.prototype), {width:600,waves:[{}],frame:2});
  const atlas = Object.assign(Object.create(FlowAtlas.prototype), {
    w:600,active:true,frame:3,glints:{show(level){assert.equal(level,null);}},beds,ripples
  });
  atlas.setObscured(true);
  atlas.invalidate();
  beds.paint();
  ripples.present(100);
  ripples.schedule();
  assert.equal(queued.size,0);
  atlas.setObscured(false);
  assert.equal(beds.city,"qingdao");
  assert.equal(ripples.waves.length,1);
  assert.deepEqual(queued,new Set([beds.frame,ripples.frame,atlas.frame]));
});

test("each place has a stable, layered bed of overlapping flowers in its city's ink", () => {
  const patterns = new Set();
  for (const [id,{city}] of Object.entries(PLACES)) {
    const blooms = meadowFlowers(id,city);
    assert.deepEqual(blooms,meadowFlowers(id,city));
    assert.ok(blooms.length >= 46 && blooms.length <= 54);
    assert.ok(blooms.every(b => b.type === city && b.radius > 0));
    assert.ok(new Set(blooms.map(b => b.ink)).size === 3);
    assert.ok(blooms.some((a,i) => blooms.slice(i+1).some(b =>
      a.tone !== b.tone && Math.hypot(a.x-b.x,a.y-b.y) < a.radius+b.radius)));
    patterns.add(blooms.map(b => b.x.toFixed(1)).join(","));
  }
  assert.equal(patterns.size, Object.keys(PLACES).length);
});

test("a newly planted memory gets a new crown position without moving existing stems", () => {
  for (const [w,h] of [[340,560],[1240,740]]) {
    const area = {x:20,y:80,w,h};
    const pts = gardenPositions(19,area);
    assert.deepEqual(gardenPositions(20,area).slice(0,19),pts);
    for (const [x,y] of pts) assert.ok(x >= 20 && x <= 20+w && y >= 80 && y <= 80+h);
    assert.equal(new Set(pts.map(p=>p.join(","))).size,19);
  }
});

test("attending two flowers draws each species' own outward fronts and releases them separately", () => {
  const drawn = [], centres = [];
  const field = Object.assign(Object.create(RippleField.prototype), {
    width: 600, height: 400, dpr: 1, canvas: {dataset: {}}, motion: {matches:false}, project: p => p,
    ctx: {setTransform(){}, clearRect(){}, save(){}, restore(){}, translate(x,y){centres.push([x,y]);},
          drawImage(ring,x,y,w){drawn.push({ring,width:w,alpha:this.globalAlpha});}}
  });
  field.waves = [[200,200],[234,206]].map((center,i) => {
    const bloom = {type:i ? "wuhan" : "nanjing", radius:46, angle:0, delay:-2.75};
    return {key:bloom.type, center, start:0, left:i ? null : 900, bloom, pin:{isConnected:false},
            current:new PetalCurrent([bloom]), plate:{ring:bloom.type}};
  });
  field.draw(1450, true);
  assert.deepEqual(centres, [[200,200],[234,206]]);
  assert.deepEqual(new Set(drawn.map(d => d.ring)), new Set(["wuhan","nanjing"]));
  assert.ok(drawn.every(d => d.width > 80 && d.alpha > 0 && d.alpha <= 1));
  field.draw(900 + AFTERGLOW, true);
  assert.deepEqual(field.waves.map(w => w.key), ["wuhan"]);
  releaseWave(field.waves, "wuhan", 5000);
  field.draw(5000 + AFTERGLOW, true);
  assert.equal(field.canvas.dataset.waves, "0");
});

test("camera landings ease in both directions and carry velocity into a new wheel target", () => {
  const dt = .0001;
  for (const t of [0, .13, .46, .78, 1])
    assert.ok(Math.abs(cameraProgress(t) + cameraProgress(1 - t) - 1) < 1e-9);
  for (const slope of [0, .8, 2.4]) {
    assert.ok(Math.abs(cameraProgress(dt, slope) / dt - slope) < .001);
    assert.ok(1 - cameraProgress(1 - dt, slope) < 1e-8);
    for (let t = 0; t < .99; t += .01)
      assert.ok(cameraProgress(t + .01, slope) >= cameraProgress(t, slope));
  }
});

test("every site has distinct dated, cited, bilingual event flowers", () => {
  const ids = new Set();
  for (const id of Object.keys(PLACES)) {
    const events = eventsForPlace(id);
    assert.ok(events.length>=2,id);
    for (const e of events) {
      assert.ok(e.id.startsWith(id+"-event-") && !ids.has(e.id));
      ids.add(e.id);
      assert.ok(e.date && e.title.length===2 && e.body.every(p=>p.length>10));
      assert.ok(e.dateLabel.every(Boolean) && /\p{Script=Han}/u.test(e.title[0]) && !/\p{Script=Han}/u.test(e.title[1]));
      assert.ok(e.sourceNames.every(Boolean) && new URL(e.sourceUrl).protocol==="https:");
    }
  }
  const jiangdongmen=eventsForPlace("jiangdongmen");
  assert.ok(jiangdongmen.length>=5);
  assert.match(jiangdongmen.find(e=>e.date==="2014-12-13").dateLabel[0],/2014年12月13日/);
  assert.deepEqual(eventsForPlace("unknown"),[]);
  assert.equal(readFlowRoute("#arrival/beijing/jiangdongmen").level,"country");
  assert.equal(readFlowRoute("#arrival/nanjing/jiangdongmen/extra").level,"country");
});

test("a passing stroke bends only nearby stems toward its travel and then settles", () => {
  const p={x:130,y:100,rootX:110,rootY:460,angle:0,velocity:0,frequency:5};
  const a={x:103,y:99}, b={x:151,y:101};
  const right=windImpulse(p,a,b,130,18);
  assert.ok(right>15 && windImpulse(p,b,a,130,18)===-right);
  assert.equal(windImpulse({...p,x:620,rootX:600},a,b,130,18),0);
  assert.equal(windImpulse(p,a,{...a,y:99},130,18),0);
  const [dx,dy]=displacedCrown(p,3);
  assert.ok(dx>10 && dy>0);
  assert.ok(displacedCrown({...p,x:p.rootX,y:p.rootY},3).every(n=>n === 0));
  p.velocity=right;
  const angles=[];
  for(let i=0;i<450;i++){settleStem(p,1/60);angles.push(p.angle);}
  assert.ok(Math.max(...angles)>.8 && Math.min(...angles)<0);
  assert.equal(p.angle,0);assert.equal(p.velocity,0);
});

test("city flowers breathe out of phase and a featured event pulses more frequently", () => {
  const phases=nationalMarks.map(m=>rhythmFor(m.id).phase);
  assert.equal(new Set(phases).size,18);
  for(const m of nationalMarks) {
    const normal=rhythmFor(m.id), featured=rhythmFor(m.id,true);
    assert.ok(featured.period<normal.period);
    const values=Array.from({length:40},(_,i)=>petalBreath(i*.31,normal));
    assert.ok(Math.max(...values)-Math.min(...values)>.45);
    assert.ok(values.every(n=>n>=0 && n<=1));
  }
});

test("each national city receives one staggered fall at its own marker", () => {
  for (const random of [()=>0,()=>.499,()=>.9999,Math.random]) {
    const score=arrivalScore(nationalMarks.length,random);
    assert.equal(score.length,18);
    assert.equal(new Set(score.map(beat=>nationalMarks[beat.index].id)).size,18);
    assert.equal(score[0].delay,0);
    for (const [i,beat] of score.entries()) {
      assert.ok(beat.fall>=600 && beat.fall<=850);
      if (i) assert.ok(beat.delay>score[i-1].delay);
    }
    assert.ok(Math.max(...score.map(beat=>beat.delay+beat.fall))<4300);
  }
});

test("the national invitation waits for the final impact and ignores an interrupted reveal", async () => {
  const reveal = Object.create(OverviewReveal.prototype);
  const pending = [], frame = () => new Promise(resolve => setImmediate(resolve));
  let ready = 0;
  Object.assign(reveal,{root:{dataset:{}},generation:0,onReveal:() => ready++,
    pins:{querySelectorAll:() => nationalMarks.map(() => ({style:{setProperty(){}}})),
      getAnimations:() => ["city-rain","city-impact","petal-breath"].map(animationName =>
        ({animationName,finished:new Promise(resolve => pending.push(resolve))}))}});
  reveal.rain();
  const first = pending.splice(0);
  reveal.stop();
  reveal.rain();
  first.forEach(resolve => resolve());
  await frame();
  assert.equal(ready,0);
  pending[0]();
  await frame();
  assert.equal(reveal.root.dataset.overview,"rain");
  pending[1]();
  await frame();
  assert.equal(ready,1);
  assert.equal(reveal.root.dataset.overview,"marks");
});

test("the garden grows dense responsive stands tied to existing records, stable on a revisit", () => {
  for (const [w,h] of [[320,568],[390,844],[1440,900],[1920,1080]]) {
    const anchors=[{id:"first",x:w*.23,y:h*.44},{id:"second",x:w*.8,y:h*.60}];
    const sample=gardenStands(w,h,90,17,anchors);
    assert.deepEqual(sample,gardenStands(w,h,90,17,anchors));
    assert.deepEqual(new Set(sample.map(s=>s.id)),new Set(["first","second"]));
    assert.equal(new Set(sample.map(s=>s.tier)).size,3);
    const flowers=sample.flatMap(s=>s.heads);
    assert.ok(flowers.length>=(w<500?48:110) && flowers.length<=294);
    assert.ok(flowers.every(f=>f.x>=0 && f.x<=w && f.y<h && f.y>90 && f.size>0));
    assert.deepEqual(new Set(flowers.map(f=>f.view)),new Set(["front","side"]));
    const added=gardenStands(w,h,90,17,[...anchors,{id:"new",x:w*.5,y:h*.55}]);
    assert.deepEqual(added.flatMap(s=>s.heads),flowers);
    assert.ok(added.some(s=>s.id==="new"));
  }
  assert.deepEqual(gardenStands(400,700,80,3,[]),[]);
});

test("a garden refresh cycles through its entire collection and keeps new contributions in reach", async () => {
  const collection = await PLACES.jiangdongmen.loadCollection();
  const events = eventsForPlace("jiangdongmen");
  const selection = new GardenSelection(events,collection);
  const originals = [...selection.regular];
  assert.equal(selection.hasMore,true);
  assert.ok(originals.some(id => collection.memories.find(m => m.id === id)?.image));
  assert.ok(originals.some(id => collection.memories.find(m => m.id === id)?.audio));
  const stillReading = new Set([...selection.featured,...selection.regular]);
  selection.advance();
  assert.ok([...selection.featured,...selection.regular].every(id => !stillReading.has(id)));
  const available = new Set([...events.map(e=>e.id), ...collection.memories
    .filter(m=>!collection.featuredLabels[m.id]).map(m=>m.id)]);
  selection.includeVisitor("visitor");
  assert.equal(selection.regular[0],"visitor");
  available.add("visitor");
  const seen = new Set();
  for (let i=0; i<=available.size; i++) {
    const batch = [...selection.featured,...selection.regular];
    assert.equal(new Set(batch).size,batch.length);
    batch.forEach(id=>seen.add(id));
    selection.advance();
  }
  assert.deepEqual(seen,available);
  const small = new GardenSelection(eventsForPlace("zhanqiao"),await PLACES.zhanqiao.loadCollection());
  assert.equal(small.hasMore,false);
  const first = [...small.featured,...small.regular];
  small.advance();
  assert.deepEqual([...small.featured,...small.regular],first);
  for(let i=0;i<5;i++) small.includeVisitor("local-"+i);
  assert.equal(small.hasMore,true);
  assert.ok(!selection.regular.includes("local-4"));
});

test("each garden offers a distinct writing prompt in both languages", () => {
  for (const side of [0,1]) {
    const prompts = Object.values(PLACES).map(s=>Array.isArray(s.prompt) ? s.prompt[side] : s.prompt);
    assert.ok(prompts.every(Boolean));
    assert.equal(new Set(prompts).size,prompts.length);
  }
});

test("every fitted city and place covers the full chart on portrait, landscape and wide screens", () => {
  const map = Object.create(FlowBasemap.prototype);
  map.resource = () => ({});
  const stops = [
    ...Object.keys(CITIES).map(city => ({level:"city",city})),
    ...Object.entries(PLACES).map(([place,site]) => ({level:"place",city:site.city,place}))
  ];
  for (const [w,h] of [[390,740],[844,390],[1440,900],[2560,1080]]) {
    for (const stop of stops) {
      const view = FlowAtlas.prototype.fit.call({w,h}, stop);
      const k = w/view.span, level = Math.max(6,Math.min(14,Math.round(Math.log2(360*k/320))));
      assert.ok(map.visibleTiles(level,view,w,h,k).complete, JSON.stringify({w,h,stop}));
    }
  }
});

test("raster budgets cap area and the longest edge and allow backing stores to be released", () => {
  for (const [w,h] of [[390,844],[1920,1080],[7680,2160],[8192,480]]) {
    const dpr = pixelRatio(w,h,3,1900000);
    assert.ok(w*h*dpr*dpr <= 1900000.01 && Math.max(w,h)*dpr <= 4096);
    assert.ok(dpr <= 3 && dpr > 0);
  }
  const canvas = {width:2560,height:1600};
  releaseCanvas(canvas);
  assert.deepEqual(canvas,{width:1,height:1});
});

test("each garden offers its own invitation after growth, including on browsers with the old global flag", async t => {
  const frames = [], preferences = new Map([["memory-flow-garden-invitation-v1","shown"]]);
  let storageAvailable = true;
  for (const [key,value] of Object.entries({
    window:new EventTarget(), document:new EventTarget(),
    localStorage:{
      getItem(key) { if (!storageAvailable) throw new Error("Storage unavailable"); return preferences.get(key); },
      setItem(key,value) { if (!storageAvailable) throw new Error("Storage unavailable"); preferences.set(key,value); }
    },
    requestAnimationFrame:fn=>frames.push(fn)
  })) {
    const old = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(() => old ? Object.defineProperty(globalThis,key,old) : delete globalThis[key]);
  }
  let shown = 0, available = true;
  const dialog = Object.assign(new EventTarget(),{
    open:false, showModal(){ this.open=true; shown++; }, close(){ this.open=false; }
  });
  const visit = new FlowerInvitation(dialog,()=>available,()=>{});
  visit.enterPlace("jiangdongmen");
  let finishGrowth;
  const finished = new Promise(resolve => { finishGrowth = resolve; });
  const animation = {animationName:"open-calyx",playState:"running",finished};
  const field = {getAnimations:()=>[animation,{animationName:"petal-breath",playState:"running"}]};
  visit.consider(field);
  const interrupted = frames.shift()();
  visit.enterPlace("zhanqiao");
  finishGrowth();
  await interrupted;
  assert.equal(shown,0);
  assert.equal(preferences.size,1);
  animation.playState = "finished";
  visit.enterPlace("jiangdongmen");
  visit.consider(field);
  available=false;
  await frames.shift()();
  assert.equal(shown,0);
  available=true;
  visit.consider(field);
  await frames.shift()();
  assert.equal(shown,1);
  visit.enterPlace("p205048");
  window.dispatchEvent(Object.assign(new Event("storage"), {
    key:"memory-flow-garden-invitation-v2:jiangdongmen", newValue:"shown"
  }));
  assert.equal(visit.seen,false,"Viewing another place in a second tab must not skip this invitation");
  for (const site of Object.keys(PLACES).filter(id => id !== "jiangdongmen")) {
    visit.enterPlace(site);
    assert.equal(visit.seen,false,site);
    visit.consider(field);
    await frames.shift()();
    assert.equal(dialog.open,true,site);
  }
  const gardenCount = Object.keys(PLACES).length;
  assert.equal(shown,gardenCount);
  const reload = new FlowerInvitation(dialog,()=>available,()=>{});
  visit.leave();
  for (const site of Object.keys(PLACES)) {
    reload.enterPlace(site);
    reload.consider(field);
    assert.equal(reload.seen,true,site);
    assert.equal(frames.length,0);
  }
  // A blocked storage backend still remembers each displayed card for this tab.
  storageAvailable = false;
  const withoutStorage = new FlowerInvitation(dialog,()=>available,()=>{});
  for (const site of ["jiangdongmen","p205048","jiangdongmen"]) {
    withoutStorage.enterPlace(site);
    withoutStorage.consider(field);
    if (frames.length) await frames.shift()();
  }
  assert.equal(shown,gardenCount+2);
  withoutStorage.leave();
  shown = 0;
  storageAvailable = true;
  const storedGardenKeys = [...preferences.keys()];
  preferences.set("memory-flow-country-invitation-v1","shown");
  const country = new FlowerInvitation(dialog,()=>available,()=>{});
  country.consider();
  country.leave();
  await frames.shift()();
  assert.equal(shown,0);
  country.consider();
  await frames.shift()();
  assert.equal(shown,1);
  country.leave();
  country.consider();
  assert.equal(frames.length,0);
  country.leave({restartVisit:true});
  country.consider();
  await frames.shift()();
  assert.equal(shown,2);
  country.leave();
  new FlowerInvitation(dialog,()=>available,()=>{}).consider();
  await frames.shift()();
  assert.equal(shown,3);
  assert.deepEqual([...preferences.keys()],[...storedGardenKeys,"memory-flow-country-invitation-v1"]);
});

test("both upright prints for each city have transparency and share the 160 by 144 stem registration", () => {
  for (const city of Object.keys(CITIES)) for (const view of ["front","side"]) {
    const url = profileURL(city,view).replace(/\.svg$/, ".webp");
    const bytes = readFileSync(new URL("../public/"+url,import.meta.url));
    assert.equal(bytes.toString("ascii",8,12),"WEBP");
    assert.equal(bytes.toString("ascii",12,16),"VP8X");
    assert.ok(bytes[20] & 0x10, url);
    assert.equal(bytes.readUIntLE(24,3)+1,480);
    assert.equal(bytes.readUIntLE(27,3)+1,432);
  }
});
