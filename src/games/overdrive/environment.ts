import * as T from 'three';
import { randomSource, texture } from './paint.ts';
import type { Light } from './tracks.ts';

const palettes = {
  Night: {
    zenith: 0x040923,
    sky: 0x193470,
    haze: 0x755381,
    sun: 0xaad9ff,
    fog: 0x27385f,
    water: 0x08192c,
    elevation: 0.27,
  },
  Day: {
    zenith: 0x2863ae,
    sky: 0x7eadd8,
    haze: 0xffedda,
    sun: 0xfff0d6,
    fog: 0xd8d4cf,
    water: 0x336779,
    elevation: 0.265,
  },
  Sunset: {
    zenith: 0x222058,
    sky: 0xad6c9e,
    haze: 0xffb27e,
    sun: 0xffdf93,
    fog: 0xc39194,
    water: 0x46476a,
    elevation: 0.09,
  },
};

export function environment(
  scene: T.Scene,
  light: Light,
  heading: number,
  centre: T.Vector3,
  shadowSize: number,
) {
  const palette = palettes[light];
  const night = light === 'Night',
    day = light === 'Day';
  const sun = new T.Vector3(Math.sin(heading), palette.elevation, -Math.cos(heading)).normalize();
  const sky = new T.Mesh(
    new T.SphereGeometry(1100, 40, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        high: { value: new T.Color(palette.zenith) },
        mid: { value: new T.Color(palette.sky) },
        low: { value: new T.Color(palette.haze) },
        glow: { value: new T.Color(palette.sun) },
        sun: { value: sun },
        night: { value: night },
      },
      vertexShader: `
      varying vec3 direction;
      void main(){
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 direction;
      uniform vec3 high,mid,low,sun,glow;
      uniform bool night;
      float hash(vec2 p) {
        vec3 p3=fract(vec3(p.xyx)*.1031);
        p3+=dot(p3,p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
      float noise(vec2 p) {
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
          mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(direction);
        float h=max(d.y,0.);
        vec3 col=mix(low,mid,smoothstep(0.,.23,h));
        col=mix(col,high,smoothstep(.12,.67,h));
        float a=length(d-sun);
        vec2 p=d.xz/(h+.065)*1.32;
        p.x*=.68;
        float n=noise(p)*.48+noise(2.1*p)*.25+noise(4.3*p)*.14+noise(9.7*p)*.074+
          noise(18.6*p)*.034+noise(35.*p)*.022;
        float cloud=smoothstep(.39,.69,n)*smoothstep(.0,.13,h);
        col=mix(col,mix(low*.57,glow,smoothstep(.51,.72,n)),cloud*(night ? .14 : .75));
        col+=glow*(.052/(.06+a)+.51*exp(-a*6.)+.4*exp(-a*14.))*(night ? .13 : 1.);
        col+=glow*(1.-smoothstep(.014,.017,a))*2.;
        if(night) col+=smoothstep(.997,1.,hash(floor(d.xz/(h+.1)*210.)))*.42*h;
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  // Shade only the sky pixels left visible after the opaque scenery.
  sky.renderOrder = 2;
  scene.add(sky);
  scene.fog = new T.FogExp2(palette.fog, night ? 0.0042 : 0.00335);
  const water = new T.Mesh(
    new T.PlaneGeometry(3200, 3200),
    new T.ShaderMaterial({
      uniforms: {
        sea: { value: new T.Color(palette.water) },
        haze: { value: new T.Color(palette.haze) },
        sun: { value: sun },
        glow: { value: new T.Color(palette.sun) },
      },
      vertexShader: `
      varying vec3 world;
      void main(){ world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.); }`,
      fragmentShader: `
      varying vec3 world;
      uniform vec3 sea,sun,glow,haze;
      void main(){
        vec3 d=normalize(world-cameraPosition);
        float waves=sin(world.z*2.1+sin(world.x*1.17))+sin(world.x*.5+world.z*4.);
        float spec=pow(max(0.,dot(normalize(vec3(d.x,-d.y+waves*.065,d.z)),sun)),240.);
        float distanceFog=smoothstep(70.,680.,length(world-cameraPosition));
        gl_FragColor=vec4(mix(sea*(1.+waves*.095)+glow*spec,haze,.69*distanceFog),1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = -5;
  water.layers.set(1);
  scene.add(water);
  const key = new T.DirectionalLight(
    day ? 0xffe3bd : night ? 0xb8d6ff : 0xffa96c,
    day ? 3.65 : night ? 1.05 : 3.25,
  );
  key.target.position.copy(centre);
  key.position.copy(centre).addScaledVector(sun, 780);
  if (!day) key.position.y += night ? 415 : 112;
  key.castShadow = !night && shadowSize > 0;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(key.shadow.camera, { left: -495, right: 495, top: 495, bottom: -495, near: 1, far: 1650 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.00043;
  key.shadow.normalBias = 0.075;
  scene.add(key.target);
  scene.add(
    key,
    new T.HemisphereLight(
      day ? 0xd5e5ff : night ? 0xafcaff : 0xffdeed,
      0x8b8090,
      day ? 1.56 : night ? 1.12 : 1.47,
    ),
  );
  const shadow = key.position.clone().sub(centre);
  shadow.multiplyScalar(key.castShadow ? -1 / shadow.y : 0).setY(0);
  return { sky, shadow };
}

export function asphalt(light: Light) {
  const night = light === 'Night';
  const rand = randomSource(135);
  const map = texture(1024, 1024, (c) => {
    c.fillStyle = night ? '#232535' : '#605f60';
    c.fillRect(0, 0, 1024, 1024);
    // Fine aggregate on top of long streaks left by resurfacing and tyre wear.
    for (let i = 0; i < 6200; i++) {
      const x = rand() * 1024,
        y = rand() * 1024,
        w = 1 + rand() ** 4 * 14,
        h = rand() * 145;
      c.fillStyle = rand() > 0.49 ? '#d9cfc309' : '#12101512';
      for (const offset of [0, -1024]) c.fillRect(x, y + offset, w, h);
    }
    for (const x of [164, 399, 625, 860]) {
      for (const sign of [-1, 1]) {
        const center = x + sign * 49;
        const r = c.createLinearGradient(center - 36, 0, center + 36, 0);
        r.addColorStop(0, '#100f1600');
        r.addColorStop(0.5, '#100f163d');
        r.addColorStop(1, '#100f1600');
        c.fillStyle = r;
        c.fillRect(center - 36, 0, 72, 1024);
      }
    }
    for (let i = 0; i < 22; i++) {
      const x = rand() * 1024,
        y = rand() * 1024;
      c.beginPath();
      c.moveTo(x, y);
      for (let j = 1; j <= 23; j++) c.lineTo(x + j * 2 + rand() * 5, y + j * 4 + rand() * 4);
      c.strokeStyle = '#1a1a2348';
      c.lineWidth = rand() * 1.6;
      c.stroke();
    }
    c.fillStyle = '#e1dcd2';
    for (const x of [275, 509, 743]) {
      for (const y of [82, 594]) c.fillRect(x, y, 7, 149);
    }
    for (let side = 0; side < 2; side++) {
      c.save();
      if (side) {
        c.translate(1024, 1024);
        c.rotate(Math.PI);
      }
      const shade = c.createLinearGradient(0, 0, 151, 0);
      shade.addColorStop(0, '#100d18d0');
      shade.addColorStop(0.26, '#17142050');
      shade.addColorStop(1, '#0b111900');
      c.fillStyle = shade;
      c.fillRect(0, 0, 151, 1024);
      c.fillStyle = '#e2deda';
      c.fillRect(48, 0, 8, 1024);
      c.fillStyle = '#939395';
      c.fillRect(0, 0, 19, 1024);
      c.fillStyle = '#282833';
      for (let y = 0; y < 1024; y += 128) c.fillRect(0, y, 19, 2);
      for (let y = 42; y < 86; y += 4) c.fillRect(2, y, 14, 2);
      c.restore();
    }
    const pixels = c.getImageData(0, 0, 1024, 1024);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const k = (rand() - 0.5) * 57 + (rand() - 0.5) * 16;
      const wear = pixels.data[i] > 172 && rand() < 0.16 ? 70 : 0;
      for (let j = 0; j < 3; j++) pixels.data[i + j] += k - wear;
    }
    c.putImageData(pixels, 0, 0);
    if (night) {
      for (let i = 0; i < 60; i++) {
        const x = rand() ** 2 * 240;
        c.fillStyle = i % 2 ? '#57adff09' : '#ffb56b09';
        c.fillRect(x, 0, rand() * 12, 1024);
        c.fillRect(1024 - x, 0, rand() * 12, 1024);
      }
    }
  });
  map.wrapT = T.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

export function facade(light: Light, style: number, resort: boolean, scale = 1, prelit = false) {
  const rand = randomSource(80 + style);
  const night = light === 'Night',
    day = light === 'Day';
  const tex = texture(512 * scale, 1024 * scale, (c) => {
    c.scale(scale, scale);
    const g = c.createLinearGradient(0, 0, 0, 1024);
    g.addColorStop(0, night ? '#233355' : day ? '#9cc5df' : '#d1a6a9');
    g.addColorStop(0.6, night ? '#131c33' : day ? '#526f8d' : '#675c79');
    g.addColorStop(1, night ? '#090f21' : day ? '#293c54' : '#29223a');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 1024);
    const wall = night
      ? ['#18243c', '#27283a', '#11182a']
      : resort
        ? ['#efdec8', '#f2eee4', '#e9bc9b']
        : ['#546580', '#9ca4ae', '#344057'];
    for (let y = 0; y < 1024; y += 64) {
      const lit = rand() > 0.55;
      for (let x = 0; x < 512; x += 32) {
        c.fillStyle = rand() > 0.64 ? '#f9edda29' : '#04081735';
        c.fillRect(x, y, 32, 64);
        if (day || rand() > 0.65) {
          c.fillStyle = rand() > 0.56 ? '#dcd0b154' : '#020e2059';
          c.fillRect(x + 2, y + 12, 28, rand() ** 2 * 38);
          c.fillStyle = '#0c152837';
          c.fillRect(x + 1, y + 55, 30, 9);
          c.fillRect(x + 15, y + 12, 2, 46);
          c.fillStyle = '#d0e7f956';
          c.fillRect(x + 2, y + 17, 1, 46);
        }
        if (!day && rand() < (lit ? 0.73 : 0.17)) {
          c.fillStyle = ['#ffe1a0', '#f1fbff', '#91d8ff', '#ffb368'][Math.floor(rand() * 4)];
          c.globalAlpha = 0.22 + rand() * 0.77;
          c.fillRect(x + 1, y + 12, 31, 42);
          c.globalAlpha = 1;
          c.fillStyle = '#1820356b';
          c.fillRect(x + 1, y + 31, 31, 2);
          c.fillRect(x + 1, y + 42, rand() * 22, 18);
        }
        c.fillStyle = wall[style];
        c.fillRect(x, y, resort ? 9 : style === 1 ? 6 : 2, 64);
      }
      c.fillStyle = wall[style];
      c.fillRect(0, y, 512, resort ? 19 : style === 2 ? 6 : 12);
      c.fillStyle = '#090d2070';
      c.fillRect(0, y + (resort ? 19 : 10), 512, 6);
      c.fillStyle = '#ffffff55';
      c.fillRect(0, y, 512, 2);
    }
  });
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  // Performance uses the light and shade painted into the windows, with a
  // per-face tint to separate neighboring walls without per-pixel specular lighting.
  const material = prelit
    ? new T.MeshBasicMaterial({ map: tex })
    : new T.MeshPhongMaterial({
        map: tex,
        shininess: 18,
        specular: 0x404047,
        emissiveMap: tex,
        emissive: night ? 0xdadada : day ? 0x454545 : 0x808080,
      });
  // Keep windows at street scale regardless of the tower's instance height.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `
      #include <uv_vertex>
      vec2 floors = max(vec2(1.),round(vec2(length(instanceMatrix[0].xyz)/1.85,
        length(instanceMatrix[1].xyz)/3.6)));
      vMapUv = uv * floors/16.;
      ${prelit ? '' : 'vEmissiveMapUv = vMapUv;'}
    `,
    );
    if (prelit) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        vec3 face = normalize(mat3(instanceMatrix) * normal);
        vColor.rgb *= .74 + .26 * dot(face, vec3(.6,.48,.64));`,
      );
    }
  };
  return material;
}
