import * as T from 'three';
import { batch, joint, texture } from './viewmodel-parts.js';
import { buildView, poseView } from './viewmodel.js';

// Every rigid part is one mesh. Clones share the geometry and surface atlas.
const actors = [], equipment = [];
const ink = 0x141c25, rubber = [0x252e36,'polymer'], steel = [0x667889,'metal'];
const cyan = 0x29edff;
const { sin, cos, PI, min, max } = Math;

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
  sprite.material.color.setScalar(4);
  parent.add(sprite);
  return sprite;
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
  const trim = civilian ? 0xf7f4af : blue ? cyan : 0xff5335;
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
    if (obj.isSprite || obj.name === 'reticle') obj.material = obj.material.clone();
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

export function createViewModel(index) {
  const model = instance(equipment[index] ??= buildView(index));
  model.userData.index = index;
  const { joints } = model.userData;
  joints.flare = flash(joints.tip,0,0);
  animateViewModel(model,{});
  return model;
}

export function animateViewModel(group, state = {}) {
  poseView(group,state);
  const { index, joints } = group.userData;
  pulse(joints.flare,state.fire ?? 0,state.time ?? 0,index === 0 ? 168 : 216);
}
