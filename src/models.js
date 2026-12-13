import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Every rigid part is one mesh. Clones share the geometry and surface atlas.
const actors = [], equipment = [];
const ink = 0x141c25, rubber = 0x252e36, steel = 0x667889, snow = 0xe3ece7;
const cyan = 0x35efff, amber = 0xff6932;
const { sin, cos, PI, min, max } = Math;
const labels = ['RESCUE', 'A // 01', 'CIVIL', 'ARC–9', 'VEKTOR', 'ATLAS', 'A1', '///', '09', '17', '06'];

function texture(paint, size = 1024) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d'), size);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

const surface = new T.MeshStandardMaterial({
  vertexColors: true, roughness: .66, metalness: .16,
  map: texture((ctx, n) => {
    // Upper quadrants: powder coating and woven fabric. Lower half: stencils.
    let seed = 93;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const image = ctx.createImageData(n, n / 2);
    for (let y = 0; y < n / 2; ++y) {
      for (let x = 0; x < n; ++x) {
        const i = (x + y * n) * 4;
        const weave = x < n / 2 ? 0 :
          14 * sin(x * 1.2) * cos(y * 1.2) + 7 * sin((x + y) * 2) -
          (x % 32 < 2 || y % 32 < 2 ? 17 : 0);
        const v = 240 + (random() - .5) * 27 + weave;
        image.data.set([v, v, v, 255], i);
      }
    }
    ctx.putImageData(image, 0, 0);
    ctx.fillStyle = '#111b24';
    ctx.fillRect(0, n / 2, n, n / 2);
    ctx.fillStyle = 'white';
    ctx.textAlign = 'center';
    ctx.font = '900 72px sans-serif';
    labels.forEach((label, i) => ctx.fillText(label, 128 + 256 * (i % 4),
      604 + Math.floor(i / 4) * 128, 222));
  }),
});

function joint(parent, name, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

// Build in joint space, remapping primitive UVs into a single atlas. Lighten
// milled corners and darken undersides to retain relief in ambient light.
function batch(parent, detail = false) {
  const parts = [];
  function add(geo, color, x, y, z, rotation = [], cloth = false, label) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const { position, normal, uv } = g.attributes;
    const colors = new Float32Array(position.count * 3);
    const paint = new T.Color(color);
    for (let i = 0; i < position.count; ++i) {
      const u = uv.getX(i), v = uv.getY(i);
      if (label !== undefined) {
        uv.setXY(i, (label % 4 + u) / 4, .5 - (Math.floor(label / 4) + 1 - v) / 8);
      } else {
        uv.setXY(i, .01 + (cloth ? .5 : 0) + u * .48, .51 + v * .48);
      }
      const edge = max(Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i)));
      const luminous = color === cyan || color === 0xff4932 || color === 0xbdeb61;
      const value = luminous ? 2.1 : .98 + .12 * normal.getY(i) + (cloth ? 0 : 1 - edge);
      paint.toArray(colors, i * 3);
      for (let j = 0; j < 3; j++) colors[i * 3 + j] *= value;
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rotation)));
    parts.push(g.translate(x, y, z));
  }
  return {
    block(c, x,y,z, w,h,d, r = 0, rot, cloth) {
      add(r ? new RoundedBoxGeometry(w,h,d,detail ? 2 : 1,r) : new T.BoxGeometry(w,h,d), c,x,y,z,rot,cloth);
    },
    oval(c, x,y,z, w,h,d, rot, cloth) {
      add(new T.SphereGeometry(1, detail ? 16 : 12, detail ? 10 : 7).scale(w/2,h/2,d/2),
        c,x,y,z,rot,cloth);
    },
    drum(c, x,y,z, r1,r2,h, rot, cloth) {
      add(new T.CylinderGeometry(r1,r2,h,detail ? 16 : 10), c,x,y,z,rot,cloth);
    },
    // Cross-section points are [forward, up], extruded across the body.
    panel(c, x, width, points, bevel = .002) {
      const shape = new T.Shape(points.map(([d,y]) => new T.Vector2(d,y)));
      const g = new T.ExtrudeGeometry(shape, {
        depth: width, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1,
      });
      g.translate(0,0,-width/2);
      const {position, uv} = g.attributes;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, .25 + position.getX(i), .5 + position.getY(i) * 2);
      }
      add(g, c,x,0,0,[0,PI/2,0]);
    },
    mark(text,c,x,y,z,w,h,angle = 0) {
      add(new T.PlaneGeometry(w,h), c,x,y,z,[0,angle,0],false,labels.indexOf(text));
    },
    finish() {
      const mesh = new T.Mesh(mergeGeometries(parts), surface);
      mesh.castShadow = mesh.receiveShadow = !detail;
      parent.add(mesh);
    },
  };
}

const flareMap = texture((ctx,n) => {
  ctx.translate(n/2,n/2);
  const glow = ctx.createRadialGradient(0,0,1,0,0,n/2);
  glow.addColorStop(0,'white');
  glow.addColorStop(.18,'#fff6bd');
  glow.addColorStop(.45,'#ff962276');
  glow.addColorStop(1,'#ff621100');
  ctx.fillStyle = glow;
  ctx.fillRect(-n/2,-n/2,n,n);
  for (let i = 0; i < 11; ++i) {
    ctx.rotate(2.4);
    ctx.beginPath();
    ctx.moveTo(0,-15);
    ctx.lineTo(120 - i * 5, 0);
    ctx.lineTo(0,19);
    ctx.fill();
  }
},256);

function flash(parent, y, z) {
  const sprite = new T.Sprite(new T.SpriteMaterial({
    map: flareMap, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  sprite.name = 'flare';
  sprite.visible = false;
  sprite.position.set(0,y,z);
  parent.add(sprite);
}

function pulse(sprite, fire, time, scale) {
  sprite.visible = fire > .035;
  if (!sprite.visible) {
    sprite.scale.setScalar(0);
    return;
  }
  sprite.material.opacity = min(1,fire * 1.8);
  sprite.material.rotation = time * 62;
  const size = scale * (.4 + fire * .6);
  sprite.scale.set(size, size, 1);
}

function buildActor(team) {
  const civilian = team === 2, blue = team === 0;
  const cloth = civilian ? 0x4c6173 : blue ? 0x476279 : 0x807456;
  const armor = civilian ? 0xff7928 : blue ? 0x293e54 : 0x302e2a;
  const trim = civilian ? 0xf7f4af : blue ? cyan : 0xff4932;
  const root = new T.Group();
  const hips = joint(root, 'hips', 0,.9,0);
  const trunk = joint(hips, 'trunk');
  const chest = batch(trunk);
  chest.block(cloth,0,.296,0, .442,.56,.279,.093,[],true);
  chest.block(armor,0,.342,0,.457,.376,.333,.063,[],true);
  chest.block(rubber,0,.032,0,.427,.103,.305,.034);
  chest.block(steel,0,.03,-.158,.096,.072,.025,.008);
  chest.drum(cloth,0,.554,0,.142,.169,.096,[],true);
  for (const s of [-1,1]) {
    chest.block(civilian ? trim : rubber,s*.149,.39,0,.073,.39,.352,.027,[0,0,-s*.09],true);
    chest.block(ink,s*.225,.026,0,.084,.14,.133,.024);
    if (!civilian) {
      chest.block(armor,s*.123,.233,-.186,.118,.167,.076,.015,[],true);
      chest.block(cloth,s*.123,.275,-.226,.112,.061,.023,.009);
      chest.block(ink,s*.123,.231,-.237,.038,.061,.01);
      chest.block(trim,s*.149,.47,-.178,.066,.033,.018);
    }
  }
  if (civilian) {
    for (const h of [.218,.31]) chest.block(trim,0,h,0,.461,.053,.367,.02);
  } else {
    chest.block(ink,0,.313,.179,.328,.39,.153,.043,[],true);
    chest.block(armor,0,.28,.237,.301,.23,.069,.024,[],true);
    for (let i = 0; i < 3; ++i) chest.block(rubber,0,.211 + i*.052,.272,.258,.022,.009);
    chest.block(trim,0,.403,.258,.25,.021,.02);
    chest.block(armor,0,.222,-.188,.111,.17,.064,.017);
  }
  const badge = civilian ? 'CIVIL' : blue ? 'RESCUE' : '///';
  chest.mark(badge,trim,0,.427,-.17,.206,.069,PI);
  chest.mark(badge,trim,0,.449,civilian ? .169 : .259,.221,.073);
  chest.finish();

  const head = joint(trunk,'head',0,.561,-.033);
  const face = batch(head);
  face.oval(civilian ? 0xbc845d : ink,0,.144,0,.26,.324,.287,[],true);
  if (!civilian) {
    face.block(armor,0,.085,-.096,.182,.124,.132,.04);
    for (let i = 0; i < 3; i++) face.block(ink,0,.053 + i*.025,-.162,.082,.012,.008);
    face.block(ink,0,.171,-.103,.257,.11,.128,.039);
    face.block(blue ? 0x135176 : 0x8d3920,0,.171,-.147,.222,.076,.056,.022);
    face.block(trim,0,.189,-.176,.178,.012,.005);
    face.oval(blue ? armor : cloth,0,.228,.001,.312,.226,.344,[],true);
    if (blue) {
      face.block(armor,0,.227,-.106,.308,.04,.186,.015);
      face.block(ink,0,.264,-.16,.067,.081,.038,.01);
      face.block(trim,0,.26,-.181,.042,.018,.01);
    } else {
      face.drum(0x5b5544,0,.032,0,.17,.19,.098,[.14],true);
      face.block(ink,0,.233,0,.302,.045,.34,.021);
    }
  } else {
    face.oval(0x372d29,0,.198,.033,.271,.245,.277);
    face.oval(0xffa124,0,.245,0,.302,.188,.33);
    face.block(armor,0,.23,-.028,.331,.032,.404,.015);
    face.block(0x35353a,0,.165,-.122,.231,.066,.072,.022);
    face.oval(0xc18d69,0,.12,-.136,.041,.068,.058);
    face.block(0x77443a,0,.079,-.13,.061,.009,.009);
  }
  for (const s of [-1,1]) {
    face.block(rubber,s*.144,.154,0,.053,.132,.09,.022);
    face.block(trim,s*.172,.172,0,.012,.031,.061);
  }
  face.finish();

  const arms = joint(trunk, 'arms', 0,.465,0);
  const hands = batch(arms);
  for (const s of [-1,1]) {
    const leg = joint(hips,`leg${s}`,s*.119,-.008,0);
    const thigh = batch(leg);
    thigh.drum(cloth,0,-.18,0,.118,.09,.436,[],true);
    thigh.block(armor,s*.093,-.178,0,.075,.183,.165,.021,[],true);
    thigh.drum(rubber,0,-.25,0,.11,.108,.039);
    thigh.finish();
    const knee = joint(leg,`knee${s}`,0,-.413,0);
    const calf = batch(knee);
    calf.drum(cloth,0,-.154,0,.095,.076,.343,[],true);
    calf.block(armor,0,-.016,-.064,.16,.181,.114,.04);
    calf.block(rubber,0,-.018,-.121,.095,.056,.014,.006);
    calf.drum(rubber,0,-.332,0,.089,.096,.162);
    calf.block(ink,0,-.411,-.049,.185,.12,.286,.043);
    calf.block(rubber,0,-.456,-.049,.189,.046,.29,.012);
    calf.finish();

    const reach = s < 0 ? .414 : .263;
    hands.oval(cloth,s*.259,-.081,-.077,.184,.316,.217,[.74],true);
    hands.block(armor,s*.294,-.033,-.056,.124,.174,.203,.035,[.48]);
    hands.block(trim,s*.358,-.035,-.057,.012,.062,.16,0,[.48]);
    hands.oval(rubber,s*.251,-.181,-.16,.161,.157,.173);
    if (civilian) {
      hands.oval(cloth,s*.156,-.238,-.171,.348,.151,.153,[0,0,s*.39],true);
      hands.oval(0xb68161,s*.048,-.295,-.179,.131,.124,.157);
    } else {
      hands.oval(cloth,s*.151,-.142,-(reach+.143)/2,.151,.154,s < 0 ? .43 : .331,
        [.23,s*.99,0],true);
      hands.block(ink,s*.033,-.093,-reach,.137,.132,.143,.043);
    }
  }
  if (!civilian) {
    hands.block(ink,0,-.011,-.326,.115,.126,.552,.017);
    hands.block(steel,0,.017,-.486,.121,.072,.228,.013);
    hands.block(trim,0,.021,-.472,.125,.023,.125);
    hands.block(rubber,0,.078,-.291,.079,.091,.144,.014);
    hands.drum(ink,0,0,-.641,.043,.043,.102,[PI/2]);
    flash(arms,0,-.741);
  }
  hands.finish();
  return root;
}

function instance(template) {
  const root = template.clone();
  const joints = {};
  root.traverse(obj => {
    if (obj.name) joints[obj.name] = obj;
    if (obj.isSprite) obj.material = obj.material.clone();
  });
  root.userData.joints = joints;
  return root;
}

export function createActor(team) {
  const group = instance(actors[team] ??= buildActor(team));
  animateActor(group,{});
  return group;
}

export function animateActor(group, {time = 0, speed = 0, pitch = 0, fire = 0, reload = 0, dead = false}) {
  const state = group.userData, j = state.joints;
  const dt = max(0,min(.1,time - (state.time ?? time)));
  state.time = time;
  state.stride = (state.stride ?? 0) + dt * (6 + speed * 1.75);
  state.fall = dead ? min(1,(state.fall || 0) + dt * 2.6) : 0;
  const fall = state.fall, walk = min(1,speed / 3.8) * (1-fall);
  const step = sin(state.stride) * walk, load = sin(reload*PI);
  j.hips.position.y = .9 + .047 * Math.abs(step) - .697 * fall;
  j.hips.rotation.set(fall*1.56,0,step*.052 + fall*.18);
  for (const s of [-1,1]) {
    j[`leg${s}`].rotation.x = .13 + s*step*.69 + .21*walk + fall*s*.034;
    j[`leg${s}`].rotation.z = s*.055;
    j[`knee${s}`].rotation.x = -.246 - max(0,s*cos(state.stride))*walk + fall*.044;
  }
  j.trunk.rotation.x = -.075 - .12*walk + .25*pitch + sin(time*2.7)*.01;
  j.head.rotation.x = .075 + .6*pitch - .23*load;
  j.arms.rotation.set(.075 + .75*pitch + .16*fire - .62*load - fall, -.04*step, .46*load);
  if (j.flare) pulse(j.flare,dead ? 0 : fire,time,.43);
}

const cross = [PI/2], side = [0,0,PI/2];
const slate = 0x384957, pearl = 0xc2ced0, copper = 0xd28a49;

function glove(parent, left, accent) {
  const b = batch(parent,true);
  const s = left ? -1 : 1;
  const sleeve = new T.Vector3(.31*s,-.235,.34).normalize();
  const axis = new T.Euler().setFromQuaternion(
    new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),sleeve));
  const rot = axis.toArray().slice(0,3);
  function band(color, t, start, end, length) {
    b.drum(color,sleeve.x*t,sleeve.y*t,sleeve.z*t,start,end,length,rot,true);
  }
  band(0x40586e,.35,.109,.067,.488);
  band(0x33475c,.166,.078,.073,.032);
  band(0x556c7d,.14,.078,.073,.021);
  band(rubber,.103,.068,.058,.063);
  band(slate,.12,.071,.071,.013);
  band(accent,.109,.07,.069,.005);
  band(ink,.07,.058,.051,.028);
  b.oval(rubber,s*.027,-.017,.028,.12,.118,.139,[.2,s*.38],true);
  b.block(0x303b42,s*.056,.003,.023,.048,.095,.109,.021,[.21,s*.35],true);
  b.block(ink,s*.074,.012,.024,.021,.064,.094,.01,[.21,s*.35]);
  for (let i = 0; i < 4; i++) {
    const y = -.029 + i*.022;
    b.oval(ink,0,y,-.034,.112,.034,.044,[0,0,.07*s],true);
    b.block(0x424c52,s*.048,y,-.024,.029,.021,.038,.009,[0,-.31*s,0],true);
  }
  b.oval(rubber,s*.043,.046,-.005,.053,.05,.121,[.19,-s*.08],true);
  b.oval(0x424e53,s*.052,.049,-.029,.042,.039,.063,[.19,-s*.08],true);
  b.mark('A1',pearl,s*.065,.021,.079,.045,.024,s*.36);
  b.finish();
}

function buildView(index) {
  const arc = index === 0, atlas = index === 2;
  const paint = arc ? pearl : atlas ? 0xa6bac3 : 0x465462;
  const accent = arc ? 0xfba244 : atlas ? cyan : 0xbdeb61;
  const reach = [.184,.341,.494][index];
  const root = new T.Group();
  const body = batch(root,true);
  const aft = arc ? -.051 : -.13;
  const end = reach - .051;
  // Layered housing, wraparound accent inlays and an illuminated spine.
  body.panel(ink,0,.081,[[aft,-.042],[.025,-.125],[.086,-.122],[.109,-.055],
    [end,-.046],[end,.026],[aft,.026]],.005);
  body.panel(paint,0,.093,[[aft,-.01],[aft,.026],[aft+.021,.047],[end-.021,.047],
    [end,.025],[end,-.021],[.089,-.023],[.057,-.007]],.004);
  body.block(rubber,0,.049,-(aft+end)/2,.038,.011,end-aft-.054,.003);
  body.block(accent,0,.055,-(aft+end)/2,.007,.002,end-aft-.062);
  body.block(ink,0,.007,-aft,.075,.063,.019,.009);
  body.block(slate,0,.006,-aft+.009,.056,.037,.002,.001);
  body.block(ink,0,.006,-aft+.01,.052,.034,.002,.001);
  body.mark(['09','17','06'][index],accent,0,.007,-aft+.0112,.048,.029);
  for (let i = 0; i < 3; ++i) {
    body.block(accent,(i-1)*.014,-.013,-aft+.01,.011,.003,.002);
  }
  for (const s of [-1,1]) {
    const x = s*.051;
    body.block(steel,s*.033,.006,-aft+.009,.003,.028,.002);
    body.block(slate,s*.031,.045,-aft-.043,.012,.006,.044,.002);
    for (let k=0;k<5;k++) body.block(steel,s*.031,.048,-aft-.027-k*.008,.011,.002,.003);
    body.mark(['ARC–9','VEKTOR','ATLAS'][index],snow,x,.019,arc ? -.047 : .034,
      arc ? .063 : .098,.024,s*PI/2);
    body.block(ink,s*.04,.042,-(aft+end)/2,.008,.007,end-aft-.062,.002);
    for (let i = 0; i < 4; ++i) {
      const d = aft+.009+i*.009;
      body.block(i === 3 ? accent : ink,x,.011,-d,.003,.039,.006,0,[-.34]);
    }
    for (const d of [aft+.056, end-.029]) {
      body.drum(rubber,x,.032,-d,.005,.005,.005,side);
      body.drum(steel,s*.054,.032,-d,.0026,.0026,.001,side);
    }
  }
  if (!arc) {
    const split = atlas ? .183 : .124;
    body.panel(slate,0,.108,[[split,-.039],[split+.023,.042],[end-.025,.042],
      [end,.016],[end,-.047],[split+.025,-.047]]);
    for (const s of [-1,1]) {
      body.block(accent,.057*s,.016,-split-.019,.005,.064,.012,0,[.31]);
      body.block(ink,.057*s,.001,-(end+split)/2-.008,.003,.04,end-split-.058,.001);
      for (let z = split+.05; z < end-.024; z += .022) {
        body.block(steel,.06*s,.001,-z,.006,.049,.009,.002,[.35]);
      }
    }
    body.panel(atlas ? slate : rubber,0,.105,[[aft,-.041],[aft+.022,-.02],
      [.013,-.02],[.053,-.068],[.023,-.103],[aft,-.108]],.004);
    body.block(rubber,0,.054,.029,.08,.021,.101,.005);
    body.block(steel,0,.066,.029,.075,.006,.095,.002);
    // Open luminous arch leaves the centre of the overlay unobstructed.
    for (const s of [-1,1]) {
      body.block(ink,s*.033,.093,.035,.011,.061,.05,.004);
      body.block(accent,s*.033,.084,.061,.004,.018,.002);
      body.block(steel,s*.026,.123,.035,.01,.026,.05,.003,[0,0,s*.71]);
    }
    body.block(rubber,0,.131,.035,.049,.009,.051,.003);
    body.block(accent,0,.069,.061,.021,.004,.002);
    for (let i = 0; i < (atlas ? 12 : 6); i++) {
      body.block(rubber,0,.052,-.125 - .022*i,.068,.009,.012,.002);
    }
    if (atlas) {
      body.panel(ink,0,.084,[[.069,-.042],[.092,-.203],[.177,-.187],[.165,-.04]]);
      for (let i = 0; i < 4; i++) {
        body.block(slate,0,-.108-i*.021,-.126,.092,.014,.081,.004,[-.17]);
      }
      body.block(accent,0,-.18,-.133,.093,.01,.088,.002,[-.17]);
    }
  } else {
    for (const s of [-1,1]) body.block(rubber,s*.029,.056,.027,.016,.02,.022,.004);
    body.block(accent,0,.059,-.101,.009,.016,.014,.003);
  }
  body.drum(rubber,0,0,-end-.011,.046,.044,.026,cross);
  body.drum(copper,0,0,-end-.026,.038,.038,.013,cross);
  body.drum(ink,0,0,-end-.044,.042,.04,.025,cross);
  body.drum(accent,0,0,-end-.047,.041,.041,.004,cross);
  body.finish();
  glove(joint(root,'right',.007,-.106,.015),false,accent);
  glove(joint(root,'left',-.041,arc ? -.129 : -.096,-[.04,.221,.294][index]),true,accent);
  flash(root,0,-reach-.066);
  return root;
}

export function createViewModel(index) {
  const model = instance(equipment[index] ??= buildView(index));
  model.userData.index = index;
  animateViewModel(model,{});
  return model;
}

export function animateViewModel(group, {time = 0, speed = 0, fire = 0, reload = 0,
  aim = 0, swayX = 0, swayY = 0}) {
  const {index,joints} = group.userData;
  const arc = index === 0;
  const walk = min(1,speed / 4);
  const weight = 1 - aim;
  const shift = sin(PI*reload);
  const travel = sin(PI*min(1,max(0,(reload-.08)/.79))) ** 2;
  const bob = sin(time*9.8)*walk;
  const kick = fire * (arc ? 1.25 : 1);
  const x = T.MathUtils.clamp(swayX,-.08,.08);
  const y = T.MathUtils.clamp(swayY,-.08,.08);
  group.position.set(
    (.186 + .012*bob + .002*sin(time*1.8))*weight + x*.35 - shift*.055,
    -(arc ? .144 : .157)*weight - (arc ? .075 : .101)*aim + .003*cos(time*2.4) +
      weight*.009*walk*cos(time*19.6) + kick*.011 - shift*.071 + y*.3,
    (arc ? -.392 : -.424) + .037*kick + shift*.023 + .025*aim);
  group.rotation.set(.089*weight + .119*kick + .28*shift + y,
    .206*weight + .38*shift - x, -.046*weight + bob*.024 - shift*.81 - kick*.019);
  joints.left.position.y = (arc ? -.129 : -.096) - travel*.258;
  joints.left.rotation.x = travel*.76;
  joints.left.rotation.z = -travel*.62;
  pulse(joints.flare,fire,time,arc ? .171 : .235);
}
